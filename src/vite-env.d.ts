/// <reference types="vite/client" />

declare module '#imports' {
  export function useColorMode(): {
    preference: 'system' | 'light' | 'dark';
    readonly value: 'light' | 'dark';
    readonly forced: boolean;
  };
}
