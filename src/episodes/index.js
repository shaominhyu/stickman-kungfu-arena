// Stickman Kung-Fu Arena — Episode Registry
// Add future episodes (e.g., EP.02 叶问 vs 泰森, EP.03 吕布 vs 赵云) here!

import { episode01 } from './ep01_bruce_vs_jackie.js';

export const EPISODES = [episode01];

export function getEpisodeById(id) {
  return EPISODES.find((ep) => ep.id === id) || EPISODES[0];
}
