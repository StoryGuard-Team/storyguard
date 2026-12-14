// Keep the original working directory usable without maintaining a second reader.
if (require.main === module) require('../server').start();
