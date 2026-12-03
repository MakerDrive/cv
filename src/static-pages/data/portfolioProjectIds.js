export const PORTFOLIO_PROJECT_SLUGS = Object.freeze([
  'robla',
  'agent-portal',
  'symbiote-video-studio',
  'adaptive-maximo-workbench',
  'autobox-v1',
  'f360-studio',
  'complexscan',
  'boothbot',
  'photopizza',
  'megavisor',
  'project-graph-mcp',
  'agent-pool-mcp',
  'browser-x-mcp',
  'context-x-mcp',
  'terminal-x-mcp',
  'symbiote-workspace',
  'symbiote-ui',
  'symbiote-node',
  'symbiote-engine',
  'photopizza-remote',
  'photosnail-public',
  'lifecycle-messaging-platform',
  'mobile-smm-platform',
]);

export const PORTFOLIO_PROJECT_IDS = Object.freeze(
  PORTFOLIO_PROJECT_SLUGS.map((slug) => `projects/${slug}`)
);
