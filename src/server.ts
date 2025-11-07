import { randomUUID } from "node:crypto";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import Fastify from "fastify";
import { authHook } from "./auth/middleware";
import { rateLimitConfig } from "./auth/rateLimiter";
import { config } from "./config/index";
import { createMCPServer } from "./mcp/server";
import { AppError } from "./utils/errors";
import { logger } from "./utils/logger";

const fastify = Fastify({
  logger: false,
  trustProxy: true,
  bodyLimit: 1048576, // 1MB
});

// 注册 CORS
fastify.register(cors, {
  origin: true,
  credentials: true,
});

// 注册速率限制
fastify.register(rateLimit, rateLimitConfig);

// 存储活跃的 transports (session ID -> transport)
const transports: Record<string, StreamableHTTPServerTransport> = {};

// 健康检查端点（无需认证）
fastify.get("/health", async () => {
  return {
    status: "ok",
    timestamp: new Date().toISOString(),
    service: "mcp-websearch",
    protocol: "MCP Streamable HTTP",
    sessions: Object.keys(transports).length,
  };
});

// MCP Streamable HTTP 端点 - POST /mcp
fastify.post(
  "/mcp",
  {
    onRequest: authHook,
  },
  async (request, reply) => {
    const sessionId = request.headers["mcp-session-id"] as string | undefined;

    const bodyMethod = (() => {
      const b = request.body;
      if (b && typeof b === "object" && "method" in b) {
        return (b as { method?: unknown }).method;
      }
      return undefined;
    })();

    logger.debug("Received MCP POST request", {
      sessionId,
      hasBody: !!request.body,
      method: bodyMethod,
    });

    try {
      let transport: StreamableHTTPServerTransport;

      if (sessionId && transports[sessionId]) {
        // 使用现有 transport
        transport = transports[sessionId];
        logger.debug("Reusing existing transport", { sessionId });
      } else if (!sessionId && isInitializeRequest(request.body)) {
        // 新的初始化请求 - 创建新 transport
        logger.info("Creating new MCP session");

        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          onsessioninitialized: (newSessionId: string) => {
            logger.info("Session initialized", { sessionId: newSessionId });
            transports[newSessionId] = transport;
          },
          onsessionclosed: (closedSessionId: string) => {
            logger.info("Session closed", { sessionId: closedSessionId });
            delete transports[closedSessionId];
          },
        });

        // 设置关闭处理器
        transport.onclose = () => {
          const sid = transport.sessionId;
          if (sid && transports[sid]) {
            logger.info("Transport closed", { sessionId: sid });
            delete transports[sid];
          }
        };

        // 连接 transport 到 MCP 服务器
        const mcpServer = createMCPServer();
        await mcpServer.connect(transport);

        // 处理请求
        await transport.handleRequest(request.raw, reply.raw, request.body);
        return;
      } else {
        // 无效请求
        logger.warn("Invalid MCP request", {
          sessionId,
          isInit: isInitializeRequest(request.body),
        });
        return reply.code(400).send({
          jsonrpc: "2.0",
          error: {
            code: -32000,
            message: "Bad Request: No valid session ID provided",
          },
          id: null,
        });
      }

      // 使用现有 transport 处理请求
      await transport.handleRequest(request.raw, reply.raw, request.body);
    } catch (error) {
      logger.error("Error handling MCP POST request", {
        error: error instanceof Error ? error.message : "Unknown error",
        sessionId,
      });

      if (!reply.sent) {
        return reply.code(500).send({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error",
          },
          id: null,
        });
      }
    }
  }
);

// MCP Streamable HTTP 端点 - GET /mcp (streaming 连接)
fastify.get(
  "/mcp",
  {
    onRequest: authHook,
  },
  async (request, reply) => {
    const sessionId = request.headers["mcp-session-id"] as string | undefined;
    const lastEventId = request.headers["last-event-id"] as string | undefined;

    if (!sessionId || !transports[sessionId]) {
      logger.warn("Invalid session ID for GET request", { sessionId });
      return reply.code(400).send("Invalid or missing session ID");
    }

    logger.info("Establishing streaming connection", {
      sessionId,
      lastEventId,
    });

    const transport = transports[sessionId];
    await transport.handleRequest(request.raw, reply.raw);
  }
);

// MCP Streamable HTTP 端点 - DELETE /mcp (终止 session)
fastify.delete(
  "/mcp",
  {
    onRequest: authHook,
  },
  async (request, reply) => {
    const sessionId = request.headers["mcp-session-id"] as string | undefined;

    if (!sessionId || !transports[sessionId]) {
      logger.warn("Invalid session ID for DELETE request", { sessionId });
      return reply.code(400).send("Invalid or missing session ID");
    }

    logger.info("Received session termination request", { sessionId });

    try {
      const transport = transports[sessionId];
      await transport.handleRequest(request.raw, reply.raw);
    } catch (error) {
      logger.error("Error handling session termination", {
        error: error instanceof Error ? error.message : "Unknown error",
        sessionId,
      });

      if (!reply.sent) {
        return reply.code(500).send("Error processing session termination");
      }
    }
  }
);

// 404 处理
fastify.setNotFoundHandler((request, reply) => {
  reply.code(404).send({
    error: "Not Found",
    path: request.url,
  });
});

// 全局错误处理
fastify.setErrorHandler((error, request, reply) => {
  if (error instanceof AppError) {
    logger.warn("Application error", {
      statusCode: error.statusCode,
      message: error.message,
      path: request.url,
    });

    reply.code(error.statusCode).send({
      error: error.message,
    });
  } else {
    logger.error("Unexpected error", {
      message: error.message,
      stack: error.stack,
      path: request.url,
    });

    reply.code(500).send({
      error: config.nodeEnv === "production" ? "Internal Server Error" : error.message,
    });
  }
});

// 启动服务器
const start = async () => {
  try {
    await fastify.listen({
      port: config.port,
      host: config.host,
    });

    logger.info("MCP WebSearch server started", {
      port: config.port,
      nodeEnv: config.nodeEnv,
      protocol: "MCP Streamable HTTP",
    });
    logger.info("Endpoints:", {
      health: `http://${config.host}:${config.port}/health`,
      mcp: `http://${config.host}:${config.port}/mcp (POST/GET/DELETE)`,
    });
  } catch (err) {
    logger.error("Failed to start server", { error: err });
    process.exit(1);
  }
};

// 优雅关闭
const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received, closing server gracefully`);

  // 关闭所有活跃的 transports
  for (const sessionId in transports) {
    try {
      logger.info(`Closing transport for session ${sessionId}`);
      await transports[sessionId].close();
      delete transports[sessionId];
    } catch (error) {
      logger.error(`Error closing transport for session ${sessionId}`, {
        error,
      });
    }
  }

  await fastify.close();
  logger.info("Server closed");
  process.exit(0);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

start();
