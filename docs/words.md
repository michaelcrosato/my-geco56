# Words: texts that can be translated, plural forms, languages
> A `t` before the backtick of what players read: ``t`Mushroom ${found} of ${all}` ``. The build lists every text, the engine's menus too, in the page, and whoever translates touches no code. A game without a `t` has none of this and pays nothing.

```ts
import { game, t } from 'geco'
const FRUIT = [t`Quince` /* a fruit */, t`Medlar` /* a fruit */, t`Sloe` /* a fruit */]
game({
  title: 'Night Orchard', tagline: 'Pick before the frost.', look: 'storybook', controls: ['jump', 'sprint', 'interact'],
  brief: 'A calm game at night. The player is a child, a boy or a girl. The owl talks like a strict grandmother.',
  lines: { 'owl.greet': { text: 'Whoo goes there, {who}?', note: 'The owl, stern but kind, to the player' } },
  play(g) {
    const s = g.state; s.picked = 0; g.world({ biome: 'autumn', size: 90, time: 'dusk' })
    const hero = g.character('ranger_f', { control: true }), owl = g.creature('owl', { pos: [2, 4], name: 'Hoot' })
    g.use(owl, { label: t`Talk`, run: () => g.say(owl, t('owl.greet', { who: hero.name })) })
    for (const [i, fruit] of FRUIT.entries()) g.pickup({ shape: 'orb', pos: [i * 3 - 3, 9], get: () => {
      s.picked++; g.hud.toast(t`You found a *${fruit}*`)
      g.hud.toast(t.n(3 - s.picked, { zero: 'The basket is full', one: '{count} fruit to go', other: '{count} fruits to go' }))
    } })
    g.hud.html('score', `<b>${t`Basket`}</b> <span>${t.num(1250)}</span>`)
    g.hud.hint(t`[sprint] to run, [jump] over the ditch`)
  },
})
```

## Writing them
- **Whole sentences**, with names and numbers in the blanks: other languages put them elsewhere. Never ``t`You have ` + n``.
- **What is counted** has plural forms: `t.n(n, { one: '{count} coin', other: '{count} coins' }, { more: 'blanks' })`. `zero` is for exactly none. Two counted things are two texts.
- **Buttons** are `[jump]`, icons `:coin:`, *word* between stars stands out, `\n` begins a new line. No HTML inside; put the text into your HTML.
- **Notes for translators**: a `/* comment */` right behind a text, or at the start of a table of texts. `max 12` in it is the room it has. Short ones need one: "Fire" may be a thing or an order. Use plain words and no puns.
- Numbers in blanks are written as the language does, 12,500 or 12.500; a year or a code goes in as text, `${String(year)}`. By hand: `t.num(3.5, 1)`, `t.list(['Ada', 'Bo'])`.
- Texts in quotes in the usual places (`title`, `label`, `text`, `hint`, `g.say`, `g.hud.toast` …) are listed without a `t`, once the game uses one somewhere. Those with `${}`, and all in HTML or on a canvas of your own, need it.
- **Names** in quotes (`name: 'Hoot'`, the `cast`, who speaks) stay names: elsewhere they are only spelled in other letters. Ordinary words, such as Old man, are translated.
- `lines: { id: text }` gives ids of your own, read with `t('id', { blanks })`, or in HTML of `page/` with `data-line="id"`.

## Trying it
```
./geco check my-game --lang en-XA    accents, a third longer, in brackets: what has none has no t (with file and line), a missing ] was cut
./geco tour my-game --lang zh-XC,ar-XB --device desktop,phone    Chinese characters; right to left
```
All three are made of your texts. `play` and `shot` take it too.

## Translations
`./geco build my-game --words` writes `dist/words.json`: all texts by id, with notes, widths, names and your `brief`. A translation is a file beside `main.ts`, such as `translations/ru.json`:
```json
{ "by": "who made it", "names": { "Hoot": "Хут" }, "lines": {
  "you_found_a.cmlk": "Найдено: *{fruit}*",
  "the_basket_is_full.q2vr": { "zero": "Корзина полна", "one": "Остался {count} плод", "few": "Осталось {count} плода", "many": "Осталось {count} плодов", "other": "Осталось {count} плода" } } }
```
- Every `{tag}` as it stands, also `{key:jump}`; it may move. Plural lines have the forms that the language needs.
- `build` and `check` tell what is missing or does not fit. A text that is changed gets a new id. Without a translation the original is shown.
- Codes: `de fr es-419 pt-BR ja zh-Hans zh-Hant ar …`; a wrong one is told the right one.
- A game written in another language says `page: { lang: 'de' }`, and gives the engine's words in `translations/de.json`.

A finished page can be translated as well: https://52in1.com/lib/hub/languages.md describes the block `game-translations` in its head.

## What players see
The game opens in the language of the address (`?lang=de`), else in the one they chose, else in the browser's. With more than one, *Language* stands on the title and in the settings, and changes everything at once. By code: `g.ui.language('de')`, `t.lang`, `t.langs` (all of them, for a menu of your own), `t.rtl`, and `g.on('language', () => …)` to write your own HTML anew.

Right to left, menus and display are mirrored, the world never. Letters that a font lacks come from the device; spacing and capitals follow the script; talk takes as long as in the source, and recorded voices stay as they are. On your own canvas: `ctx.direction = t.rtl ? 'rtl' : 'ltr'`.

## Pitfalls
- Compare and save ids, never texts, which change with the language. `g.menu` and `g.option` give the id, or the text of the source.
- What belongs to no language, such as a code, stands in an element with `translate="no"`.
- A game about words (a quiz, a crossword) says so: `brief: { text, wordPlay: true }`.
