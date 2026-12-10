# ADR-0024: A colour per property, from all property texts; date filter periods

- **Status:** Accepted
- **Date:** 2026-12-10
- **Amends:** [ADR-0022](0022-due-date-exceptions-and-remembered-filters.md)

## Context

The owner wants to see at a glance which property a row belongs to, in every list, with one colour per property or group of properties that is the same everywhere. The spreadsheet has no list of the properties: they are free texts in the property columns. The owner also wants the date columns filtered by periods such as "Tento kalendářní měsíc".

## Decision

1. A property text ("Byt A", or a group "Byt A, Byt B" as written) is coloured by a hue from a fixed set of 24, between green and violet (90° to 305°). Red, orange and yellow are left out, because the app marks faulty rows in red and warnings in amber, and a tinted row must not look like a problem. Each text prefers the hue derived from a hash of the text; the texts are taken in alphabetical order, and a text whose hue is taken gets the next free one. The texts are all those of "Příjmy a výdaje" and "Pohledávky a závazky", read once per spreadsheet and session, plus those of the list shown.
2. Nothing about the colours is stored: they follow from the data each time.
3. A date filter may hold a period (`today`, `last7Days`, `thisMonth`, `thisAndLastMonth`) instead of dates. The period is what is remembered on the device (ADR-0022), and its dates are counted from the day the list is shown.

## Alternatives considered

- **A hue from the hash alone:** the same on every device without reading anything more, but two of a handful of properties often land on the same or a close hue.
- **Hues in the order the properties are first seen:** unique, but a property would change colour between visits depending on which list was opened first.
- **Colours stored on the device or in the spreadsheet:** unique and stable, but more to keep in sync, and the device would keep property names (ADR-0001).

## Consequences

- The first list opened in a session reads the two record sheets once more.
- A new property can move another property to a different colour only when both prefer the same hue.
- Beyond 24 property texts, colours repeat; with the hues limited to green through violet, neighbouring hues are close, so many properties are told apart more by the stripe than by the tint.
- Filters saved before this change keep working: a date filter without a period is a range or an exact date as before.
