import { MeetingMemoryApi } from '@meeting-memory/shared';

declare global {
  interface Window {
    meetingMemory?: MeetingMemoryApi;
  }
}

export {};
