export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface OkResponse {
  ok: true;
}

export interface IdResponse {
  id: string;
}

export interface ListResponse<T> {
  items: T[];
  nextCursor?: string;
}

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export type Iso8601 = string;

export type Nullable<T> = T | null;
