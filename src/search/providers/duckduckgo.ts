import fetch from 'node-fetch';
import type { SearchOptions, SearchResult } from '../types';
import { SearchProvider } from './base';

interface DuckDuckGoResult {
  title: string;
  href: string;
  body: string;
}

interface DuckDuckGoResponse {
  results?: DuckDuckGoResult[];
}

/**
 * DuckDuckGo 搜索引擎实现
 * 使用 DuckDuckGo HTML API 进行搜索
 */
export class DuckDuckGoProvider extends SearchProvider {
  readonly name = 'duckduckgo';

  private readonly baseUrl = 'https://html.duckduckgo.com/html/';

  /**
   * 执行 DuckDuckGo 搜索
   */
  async search(query: string, options?: SearchOptions): Promise<SearchResult[]> {
    const maxResults = options?.maxResults || 10;

    try {
      // DuckDuckGo HTML 搜索需要 POST 请求
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 (compatible; MCP-WebSearch/1.0)',
        },
        body: new URLSearchParams({
          q: query,
          b: '',
          kl: 'wt-wt',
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

    // 使用正则表达式提取搜索结果
    // 这是一个简化的解析器，实际生产环境建议使用 cheerio 或 jsdom
    const resultPattern =
      /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([^<]+)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;

    let match: RegExpExecArray | null = null;
    let count = 0;

    match = resultPattern.exec(html);
    while (match !== null && count < maxResults) {
      const [, url, title, snippet] = match;

      if (url && title) {
        results.push({
          title: this.decodeHtml(title.trim()),
          url: this.extractUrl(url),
          snippet: this.decodeHtml(this.stripHtml(snippet).trim()),
          source: this.name,
        });
        count++;
      }

      match = resultPattern.exec(html);
    }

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

  /**
   * 移除 HTML 标签
   */
  private stripHtml(html: string): string {
    return html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  }

  /**
   * 解码 HTML 实体
   */
  private decodeHtml(html: string): string {
    const entities: Record<string, string> = {
      '&amp;': '&',
      '&lt;': '<',
      '&gt;': '>',
      '&quot;': '"',
      '&#039;': "'",
      '&nbsp;': ' ',
    };

    return html.replace(/&[^;]+;/g, (entity) => entities[entity] || entity);
  }
}
