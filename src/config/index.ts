import dotenv from "dotenv";

dotenv.config();

export interface Config {
  port: number;
  host?: string;
  nodeEnv: string;
  apiTokens: string[];
  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };
  search: {
    timeoutMs: number;
    maxResults: number;
  };
}

function parseApiTokens(tokens: string | undefined): string[] {
  if (!tokens) {
    throw new Error("API_TOKENS environment variable is required");
  }
  return tokens
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

export const config: Config = {
  port: Number.parseInt(process.env.PORT || "3000", 10),
  host: process.env.HOST || "0.0.0.0",
  nodeEnv: process.env.NODE_ENV || "development",
  apiTokens: parseApiTokens(process.env.API_TOKENS),
  rateLimit: {
    windowMs: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS || "900000", 10),
    maxRequests: Number.parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "100", 10),
  },
  search: {
    timeoutMs: Number.parseInt(process.env.SEARCH_TIMEOUT_MS || "10000", 10),
    maxResults: Number.parseInt(process.env.MAX_SEARCH_RESULTS || "10", 10),
  },
};
