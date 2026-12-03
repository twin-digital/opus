## REMOVED Requirements

### Requirement: A build of a product with packages stops

**Reason**: `wishem build` bundles the product packages that the product scripts import (spec `wishem/distribution/product-build`, "The product build holds the product packages that the scripts import").

**Migration**: None. A product with `dependencies` builds. A designer who removed dependencies to build can add them again.
