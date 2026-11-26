import type { StudioAPI } from '../../main/preload';

declare global {
  interface Window {
    studio: StudioAPI;
  }
}
