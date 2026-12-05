## ADDED Requirements

### Requirement: The package request

The package request SHALL be a warning callout with the title `Add <name> to the <side>?`, a list of the terms `Version`, `Range`, `Size`, `Dependencies`, and `Install script`, the maker button `Allow` and the neutral button `Deny`, and an optional problem line. It SHALL take all its content as props and show each text as a string child.

#### Scenario: A package with no install script

- **WHEN** the request gets `simplex-noise`, the side `product`, the version `4.0.3`, the range `^4.0.0`, the size 108215, and 0 dependencies
- **THEN** it shows `Add simplex-noise to the product?`, `4.0.3`, `^4.0.0`, `108.2 kB`, `0`, `None in the package`, **Allow**, and **Deny**

### Requirement: The package request shows an install script and an unknown size

With `installScript`, the request SHALL show the badge `Install script` (warning) and the text `The workbench installs it with no install script, so it can fail.` Without `installScript`, the term `Install script` SHALL show `None in the package`. A size of `null` SHALL show `Unknown`. A size under 1000 bytes SHALL show `<n> bytes`, else kB or MB with one decimal (1000 as the base).

#### Scenario: An install script

- **WHEN** the request gets `installScript: true` and the size `null`
- **THEN** it shows `Unknown`, the badge `Install script`, and that text

### Requirement: The style guide shows the package request

The components section SHALL show, in light mode and in dark mode, the specimens "Package request", "Package request, install script", "Package request, answering", "Package request, refused", "Package request, not connected", "Wish turn, waiting for you", "Wish turn, waiting for you, narrow" (320 px, a long name that wraps), and "Wish turn, answered requests".

#### Scenario: The specimens of the package request

- **WHEN** a person opens the components section
- **THEN** it shows each specimen of the package request in light mode and in dark mode, and the axe check of the section finds no violation
