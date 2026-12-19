/// <reference types="vite/client" />
/** True in development and in the build for the browser tests; production builds drop the code behind it. */
declare const __TEST_BUILD__: boolean;

/** Version of the web package. */
declare const __VERSION__: string;
