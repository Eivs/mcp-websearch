import { config } from '../config/index';

/**
 * Fastify 速率限制配置
 */
export const rateLimitConfig = {
  max: config.rateLimit.maxRequests,
  timeWindow: config.rateLimit.windowMs,
  errorResponseBuilder: () => ({
    error: 'Too many requests from this IP, please try again later',
    statusCode: 429,
  }),
};
