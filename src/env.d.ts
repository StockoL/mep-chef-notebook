/** The app's version from package.json, put in by Vite at build time (vite.config.ts → define). */
declare const __APP_VERSION__: string;

/** Which deployment this build is for (vite.config.ts → deploymentKind). Read it through src/config/deployment.ts. */
declare const __GUS_DEPLOYMENT__: 'development' | 'test' | 'preview' | 'production';
