# Third-Party Notices

The FallSense web app includes material from the third-party projects below.

## Sedap Admin Dashboard Template

The UI layout, design tokens and components (`app/`, `components/`, `app/globals.css`, `tailwind.config.js`) are adapted from the **Sedap** admin dashboard template.

- Design: Peterdraw
- Code: Hummingbird UI (https://hbui.dev), made and distributed by ThemeWagon (https://themewagon.com/themes/sedap/)
- License: MIT (the `LICENSE` file shipped with the download), plus ThemeWagon's free-theme terms (https://themewagon.com/license)
- Attribution: the MIT copyright and license notice is kept in this file. The app no longer shows an on-screen template credit.
- Not allowed under ThemeWagon's free-theme terms: compiling its themes into a competing theme service, or using them in derivative themes or theme generators. This project does neither.

```
MIT License

Copyright (c) 2026 Hummingbird UI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fonts

**Figtree** (Erik Kennedy) and **IBM Plex Sans Thai** (IBM) are used under the SIL Open Font License 1.1 (https://openfontlicense.org). `next/font/google` downloads them at build time and serves them from this app.

## Look and feel

The layout (a framed console with a sidebar, a large picture and cards beside it) follows public dashboard examples. Only the general style was followed: no code, images or other assets were copied. The logo and the bathroom pictures were made for this project.

## npm packages

Packages installed through npm (Next.js, React, Prisma, Better Auth, Tailwind CSS, three.js, Lucide icons and others) keep their own licenses. Each one is listed in `package.json`, and its license file is in `node_modules/<package>/`.
