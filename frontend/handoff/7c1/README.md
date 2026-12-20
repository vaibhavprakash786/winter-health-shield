# Stage 7C.1 · Design foundation

This review covers shared styling, language and display controls. No account, environmental or infrastructure configuration changes are required. All screenshots use the local test server, signed out.

| Screen | Baseline | Light | Dark |
| --- | --- | --- | --- |
| Landing at 1440 px | [Before](before-home.jpg) | [Light](after-home.jpg) | [Dark](after-dark.jpg) |
| Emergency at 375 px | [Before](before-mobile.jpg) | [Light](after-mobile.jpg) | [Dark](after-night-mobile.jpg) |
| Display controls | New | — | [English on tablet](after-preferences.jpg) · [Hindi on mobile](after-hindi.jpg) |

## Audit

- The original landing page measured 3,197 CSS pixels tall at 1440 × 960. Registration and how-it-works actions repeat in the hero and navigation. Group the supporting material below the city search in the landing milestone. The initial header had little room for additional controls.
- The weather, air and planner pages repeat provider labels, day and time formatting, warning panels and disclosure markup. The landing and app shells use different navigation, but both use the language selector. One companion control now supplies display preferences in both shells.
- The daily planner stacks routine, journal, medication, education, backup and environmental sections. Preserve in-progress entries when introducing secondary navigation in 7C.4.
- The dashboard contract supplies optional hourly observations, solar times and activity windows. Check individual values before displaying them. A resolved district, state and hourly condition code are not guaranteed. Do not derive pollution or medical guidance from the illustration.
- PR #2 is separate. A trial three-way comparison against the original main identified conflicts in AccountProvider.tsx and layouts/PublicLayout.tsx. Preserve the expiry listener, public route exclusions, translated feedback and public footer links together at integration. App.tsx also changed on both branches. Exercise the cloud guards and translate the incoming privacy copy before release.

## Design decisions

The [NHS typography guidance](https://service-manual.nhs.uk/design-system/styles/typography) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/) informed the readable type scale, keyboard focus and reflow checks. [Mayo Clinic](https://www.mayoclinic.org/diseases-conditions/heart-disease/in-depth/heart-disease-prevention/art-20046502), [Cleveland Clinic](https://my.clevelandclinic.org/health/diseases/12342-common-cold) and the [American Heart Association](https://www.heart.org/en/health-topics/consumer-healthcare/what-is-cardiovascular-disease/cold-weather-and-cardiovascular-disease) informed the use of short, scannable sections. For later weather work, compare the [Met Office forecast guide](https://weather.metoffice.gov.uk/guides/what-does-this-forecast-mean) and [mobile Weather navigation](https://support.apple.com/guide/iphone/check-the-weather-iph1ac0b35f/26/ios/26) for separating current readings from detailed forecasts. No external artwork was copied.

Use src/tokens.css for semantic roles, chart series, rhythm, elevation, corner radii, focus and motion. src/styles.css maps existing Tailwind classes to these roles. The base reading size is 18 px at default browser settings with a 1.6 line height. Larger text scales the root by 118.75%. Prefer native labels, dialog focus management and checkboxes. Keep emergency actions immediate.

The device theme is the default. Paired CSS colours respond to OS changes, with a light fallback for older engines. The inline bootstrap restores only validated display preferences before painting. The browser stores theme, large text and motion under whs.display and locale under whs.language. These apply across accounts on a shared device. No personal records are stored by these preferences.

## Verification notes

Vite production entry sizes in compressed kilobytes on the same workstation

| Asset | Original bilingual build | Foundation | Increase |
| --- | ---: | ---: | ---: |
| JavaScript | 299.72 | 301.08 | 1.36 |
| CSS | 9.31 | 10.85 | 1.54 |

No new dependencies or font downloads. The main JavaScript chunk still exceeds Vite's 500 kB warning threshold. Compare route-level splitting before the final performance review. These figures measure output size only. They do not measure loading time on mobile networks.

| Foreground on surface | Light contrast | Dark contrast |
| --- | --- | --- |
| Main text | 13.10 | 13.39 |
| Secondary text | 7.22 | 9.79 |
| Links | 7.65 | 9.41 |
| Caution | 7.09 | 10.48 |
| Emergency | 7.02 | 7.40 |
| Focus outline | 7.25 | 11.54 |

Ratios use relative luminance of the token pairs. They do not certify every component, image overlay or third-party chart. Run the production build before Playwright. The display suite checks keyboard selection and dismissal, focus restoration, OS changes, persistence, emergency dialing links, blocked storage, Hindi, larger type, reduced motion and dialog overflow. Viewports cover 320, 375, 768, 1024 and 1440 CSS pixels. Native screen reader review, physical device testing, 200% browser zoom and full WCAG review remain outstanding. Follow the [language review checklist](../language-review.md) with a fluent reviewer before approving medical or emergency copy.
