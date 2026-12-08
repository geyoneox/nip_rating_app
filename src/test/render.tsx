import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { lightThemeOptions } from "../theme/themeOptions";

const theme = createTheme(lightThemeOptions as any);

/** Renders with the app's real MUI theme, so theme defaults (button variants, etc.) are tested too. */
export const renderWithTheme = (ui: ReactElement) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
