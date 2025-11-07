import * as cheerio from "cheerio";
import fetch from "node-fetch";
import type { SearchOptions, SearchResult } from "../types";
import { SearchProvider } from "./base";

/**
 * DuckDuckGo 搜索引擎实现
 * 使用 DuckDuckGo HTML API 进行搜索
 */
export class DuckDuckGoProvider extends SearchProvider {
  readonly name = "duckduckgo";

  private readonly baseUrl = "https://html.duckduckgo.com/html/";

  /**
   * 执行 DuckDuckGo 搜索
   */
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const maxResults = options?.maxResults || 10;

    try {
      // DuckDuckGo HTML 搜索需要 POST 请求
      const response = await fetch(this.baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 (compatible; MCP-WebSearch/1.0)",
        },
        body: new URLSearchParams({
          q: query,
          b: "",
          kl: "wt-wt",
        }).toString(),
      });

      if (!response.ok) {
        throw new Error(`DuckDuckGo API returned ${response.status}`);
      }

      const html = await response.text();
      const results = this.parseHtmlResults(html, maxResults);

      return results;
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`DuckDuckGo search failed: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * 解析 HTML 搜索结果
   */
  private parseHtmlResults(html: string, maxResults: number): SearchResult[] {
    const results: SearchResult[] = [];
    const $ = cheerio.load(html);

    // 使用 cheerio 选择器提取搜索结果
    const resultElements = $(".result");

    resultElements.each((_, element) => {
      if (results.length >= maxResults) {
        return false; // 停止迭代
      }

      const $element = $(element);

      // 提取标题和 URL
      const titleLink = $element.find(".result__a");
      const title = titleLink.text().trim();
      const url = titleLink.attr("href");

      // 提取摘要
      const snippetElement = $element.find(".result__snippet");
      const snippet = snippetElement.text().trim();

      if (url && title) {
        results.push({
          title: title,
          url: this.extractUrl(url),
          snippet: snippet,
          source: this.name,
        });
      }
    });

    return results;
  }

  /**
   * 从 DuckDuckGo 重定向 URL 中提取真实 URL
   */
  private extractUrl(duckUrl: string): string {
    try {
      // DuckDuckGo 使用重定向 URL，格式为 /l/?uddg=<encoded_url>
      const match = duckUrl.match(/uddg=([^&]+)/);
      if (match) {
        return decodeURIComponent(match[1]);
      }
      return duckUrl;
    } catch {
      return duckUrl;
    }
  }
}
