# @thrashplay/wishem-ui

The general components of the Wishem catalog, with the design tokens and the CSS of the workbench. This package is private.

## Use

```ts
import { Button, Callout } from '@thrashplay/wishem-ui'
```

```css
@import '@thrashplay/wishem-ui/theme.css';
```

The entry exports only the top-level components and the types of their props. It exports no hook and no helper.

## Components

`Badge`, `Button`, `Callout`, `Checkbox`, `Divider`, `Field`, `Panel`, `Quote`, `Select`, `Spinner`, `Tabs`, `TextArea`, `TextInput`, `ThemeScope`, `Thumbnail`, and `ZeroState`.

## Tokens and CSS

- `src/styles/tokens.css` holds the token values.
- `src/styles/theme.css` is the Tailwind entry. It scans the source of this package.
- The style guide in `workbench-app` shows each component and token.
