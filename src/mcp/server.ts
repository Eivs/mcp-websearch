import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { config } from "../config/index";
import { DuckDuckGoProvider } from "../search/providers/duckduckgo";
import { logger } from "../utils/logger";

/**
 * 生成当前时间上下文字符串
 */
function getCurrentTimeContext(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const weekday = weekdays[now.getDay()];

  return `${year}-${month.toString().padStart(2, "0")}-${day
    .toString()
    .padStart(2, "0")} ${weekday}`;
}

/**
 * 生成 Web Search MCP 工具定义
 * 包含当前时间上下文以提高时间相关查询的准确性
 */
function getWebSearchTool(): Tool {
  const timeContext = getCurrentTimeContext();

  return {
    name: "web_search",
    description: `Search the web using DuckDuckGo. Returns a list of search results with titles, URLs, and snippets. If the user's question is related to time, the current date:${timeContext}`,
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "The search query string",
        },
        max_results: {
          type: "number",
          description: "Maximum number of results to return (default: 10)",
          default: 10,
        },
      },
      required: ["query"],
    },
  };
}

/**
 * 创建 MCP 服务器实例
 */
export function createMCPServer(): Server {
  const server = new Server(
    {
      name: "mcp-websearch",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  const searchProvider = new DuckDuckGoProvider();

  // 注册工具列表处理器
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [getWebSearchTool()],
    };
  });

  // 注册工具调用处理器
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    if (name !== "web_search") {
      throw new Error(`Unknown tool: ${name}`);
    }

    if (!args || typeof args !== "object") {
      throw new Error("Invalid arguments");
    }

    const query = (args as { query?: unknown }).query;
    if (typeof query !== "string" || !query.trim()) {
      throw new Error("Query must be a non-empty string");
    }

    const maxResults =
      typeof (args as { max_results?: unknown }).max_results === "number"
        ? (args as { max_results: number }).max_results
        : config.search.maxResults;

    logger.info("Executing web search", { query, maxResults });

    try {
      const response = await searchProvider.searchWithTimeout(query, {
        maxResults,
        timeout: config.search.timeoutMs,
      });

      logger.info("Search completed", {
        query,
        resultsCount: response.results.length,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(response, null, 2),
          },
        ],
      };
    } catch (error) {
      logger.error("Search failed", {
        query,
        error: error instanceof Error ? error.message : "Unknown error",
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              error: error instanceof Error ? error.message : "Search failed",
              query,
            }),
          },
        ],
        isError: true,
      };
    }
  });

  return server;
}

/**
 * 启动 MCP 服务器（Stdio 模式）
 */
export async function startMCPServer(): Promise<void> {
  const server = createMCPServer();
  const transport = new StdioServerTransport();

  logger.info("Starting MCP server in stdio mode");

  await server.connect(transport);

  logger.info("MCP server started successfully");
}
