import api from '@/lib/api';
import { PromptRequest, Tool, ToolResponse } from '@/types/tool';

export const toolService = {
  async getTools(): Promise<Tool[]> {
    return (await api.get('/api/tools')).data;
  },
  async submitPrompt(toolId: string, prompt: string): Promise<ToolResponse> {
    return (await api.post(`/api/tools/${toolId}/prompt`, { prompt })).data;
  },
  async getRequestHistory(): Promise<PromptRequest[]> {
    return (await api.get('/api/tools/history')).data;
  },
};
