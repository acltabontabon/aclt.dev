export interface PagesServer {
  origin: string;
  use(dir: string): void;
  close(): Promise<void>;
}
export function serve(options?: { port?: number; dir?: string }): Promise<PagesServer>;
