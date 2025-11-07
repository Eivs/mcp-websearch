import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config/index";
import { UnauthorizedError } from "../utils/errors";
import { logger } from "../utils/logger";

/**
 * Fastify 认证钩子
 * 支持两种认证方式:
 * 1. Authorization: Bearer <token>
 * 2. X-API-Key: <token>
 */
export async function authHook(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    // 从 header 中获取 token
    const authHeader = request.headers.authorization;
    const bearerToken = authHeader?.startsWith("Bearer ")
      ? authHeader.replace("Bearer ", "")
      : undefined;
    const apiKeyToken = request.headers["x-api-key"] as string | undefined;

    const token = bearerToken || apiKeyToken;

    if (!token) {
      logger.warn("Authentication failed: No token provided", {
        ip: request.ip,
        path: request.url,
      });
      throw new UnauthorizedError("No authentication token provided");
    }

    // 验证 token
    if (!config.apiTokens.includes(token)) {
      logger.warn("Authentication failed: Invalid token", {
        ip: request.ip,
        path: request.url,
      });
      throw new UnauthorizedError("Invalid authentication token");
    }

    logger.debug("Authentication successful", {
      ip: request.ip,
      path: request.url,
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      reply.code(401).send({ error: error.message });
      return;
    }
    throw error;
  }
}
