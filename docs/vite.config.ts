import tailwindcss from "@tailwindcss/vite";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import press from "fumapress/vite";
import { defineConfig } from "vite";
import registry from "./public/r/registry.json";

export default defineConfig({
  // Expose only display names to the lazy search dialog.
  define: {
    __REGISTRY_TITLES__: JSON.stringify(
      Object.fromEntries(registry.items.map(({ name, title }) => [name, title])),
    ),
  },
  plugins: [
    press({ components: "./src/site/components/mdx-components.tsx" }),
    fumadocsMdx({
      forcedConfig: {
        default: {
          mdxOptions: {
            rehypeCodeOptions: {
              themes: { dark: "dark-plus" },
              defaultColor: false,
            },
          },
        },
      },
    }),
    tailwindcss(),
  ],
  resolve: {
    tsconfigPaths: true,
  },
});
