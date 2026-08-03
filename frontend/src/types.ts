export interface SessionInfo {
  id: string;
  name: string;
  cwd: string;
  shell: string;
  pid: number;
  status: 'running' | 'closed';
  createdAt: number;
}
