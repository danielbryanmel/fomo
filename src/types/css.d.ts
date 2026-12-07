// Import de CSS só para efeito colateral (ex.: 'maplibre-gl/dist/maplibre-gl.css' no mapa web).
// O expo-env.d.ts (gerado pelo `expo start`, fora do git) já declara isso; este arquivo garante o
// mesmo resultado num clone limpo e no CI.
declare module '*.css';
