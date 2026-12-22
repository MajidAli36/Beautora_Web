/** Browser / server-action hosts registered for Beautora production. */
export const BEAUTORA_PRODUCTION_HOSTS = [
  "www.beautora.app",
  "beautora.app",
  "158.220.118.8",
  "158.220.110.8",
  "localhost:3000",
] as const;

export const BEAUTORA_PRODUCTION_ORIGINS = [
  "https://www.beautora.app",
  "https://beautora.app",
  "http://158.220.118.8",
  "https://158.220.118.8",
  "http://158.220.110.8",
  "https://158.220.110.8",
  "http://localhost:3000",
  "https://localhost:3000",
] as const;
