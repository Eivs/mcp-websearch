import type { SearchOptions, SearchResponse, SearchResult } from '../types';

/**
 * 搜索引擎基类
 * 所有搜索引擎实现都需要继承这个类
 */
export abstract class SearchProvider {
  abstract readonly name: string;

  /**
   * 执行搜索
   * @param query 搜索查询
   * @param options 搜索选项
   */
  abstract search(query: string, options?: SearchOptions): Promise<SearchResult[]>;

  /**
   * 格式化搜索响应
   */
  protected formatResponse(query: string, results: SearchResult[]): SearchResponse {
    return {
      query,
      results,
      totalResults: results.length,
      engine: this.name,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * 带超时的搜索
   */
  async searchWithTimeout(query: string, options?: SearchOptions): Promise<SearchResponse> {
    const timeout = options?.timeout || 10000;

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Search timeout')), timeout);
    });

    try {
      const results = await Promise.race([this.search(query, options), timeoutPromise]);

      return this.formatResponse(query, results);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Search failed: ${error.message}`);
      }
      throw error;
    }
  }
}
