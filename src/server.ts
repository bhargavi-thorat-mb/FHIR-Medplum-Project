// Must be the very first import: TypeDI's decorators need the metadata
// polyfill in place before any decorated class is evaluated.
import "reflect-metadata";

// Imported next so a bad configuration throws here, on boot, rather than
// surfacing later on whichever request happens to need the missing value.
import { env } from "./config/env";

import app from "./app";

app.listen(env.PORT, () => {
  console.log(`Server running on port ${env.PORT}`);
});
