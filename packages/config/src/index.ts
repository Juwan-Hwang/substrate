/**
 * @substrate-platform/config — Shared configuration: feature manifest, tsconfig, biome.
 */

export {
  checkFeatureEnv,
  type DefineEnvOptions,
  defineEnv,
  type EnvIssue,
  EnvValidationError,
  FEATURE_ENV_REQUIREMENTS,
} from './env';
export type { FeatureManifest } from './features';
export {
  aiArchiveFeatures,
  featureManifestSchema,
  features,
  graphicsLabFeatures,
  initFeatures,
  isEnabled,
  minimalSiteFeatures,
  realtimeRoomFeatures,
  referenceFeatures,
  validateEnv,
} from './features';
