export interface SearchResult {
  title: string;
  url: string;
  snippet: string;
  source: string;
  publishedDate?: string;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  totalResults: number;
  engine: string;
  timestamp: string;
}

export interface SearchOptions {
  maxResults?: number;
  timeout?: number;
}
