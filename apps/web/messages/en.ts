import type uk from './uk';

const en: typeof uk = {
  meta: {
    title: 'UNO Online — play UNO with friends',
    description: 'Free online UNO for friends: create a room, share the code and play in real time.',
  },
  nav: {
    home: 'Home',
    rules: 'Rules',
    cards: 'Cards',
    demo: 'Demo game',
    language: 'Language',
  },
  home: {
    tagline: 'The classic card game for friends. Online, in real time.',
    playDemo: 'Play a demo against bots',
    readRules: 'Game rules',
    soon: 'Coming soon: sign-up, rooms with codes and online games with friends.',
    features: [
      { title: 'Play with friends', text: 'Create a room, share the code and play together, 2 to 10 players.' },
      { title: 'Fair play', text: 'All game logic runs on the server: nobody can see your cards.' },
      { title: 'Any device', text: 'Computer, tablet or phone.' },
    ],
    stageNote: 'This is the stage 1 build: the game engine and a demo against bots right in your browser.',
  },
  colors: { red: 'red', yellow: 'yellow', green: 'green', blue: 'blue' },
  game: {
    youInLog: 'Player (you)',
    you: 'You',
    bot: 'Bot {n}',
    players: 'Players',
    newGame: 'New game',
    yourTurn: 'Your turn',
    turnOf: 'Turn: {name}',
    direction: 'Direction',
    clockwise: 'clockwise',
    counterClockwise: 'counter-clockwise',
    activeColor: 'Active colour',
    deck: 'Deck',
    draw: 'Draw a card',
    keep: 'Keep the card',
    uno: 'UNO!',
    catchUno: 'Catch {name}!',
    chooseColor: 'Choose a colour',
    draw4Title: '{name} played +4',
    accept: 'Draw 4 cards',
    challenge: 'Challenge',
    challengeHint: 'If they had a card of the active colour, they draw 4. If not, you draw 6.',
    timer: '{s} s',
    winner: '{name} wins!',
    youWon: 'You won!',
    points: 'Points: {points}',
    cardsLeft: 'Cards left',
    playAgain: 'Play again',
    log: 'Game log',
    cards: '{n} cards',
    demoNote: 'Demo mode: the game runs in your browser against bots. In online games the server does the same work.',
    events: {
      played: '{name}: {card}',
      drew: '{name} draws {count}',
      passed: '{name} passes',
      skipped: '{name} is skipped',
      reversed: 'Direction reversed',
      colorChosen: '{name} picks {color}',
      challengeOk: '{name} challenged +4 and won',
      challengeFail: '{name} challenged +4 and lost',
      unoCalled: '{name}: UNO!',
      unoCaught: '{name} caught {target} without UNO (+{penalty})',
      deckReshuffled: 'Deck reshuffled',
      timeout: '{name} ran out of time',
      gameOver: '{name} wins with {points} points',
    },
  },
  cards: {
    title: 'UNO cards',
    intro: 'The classic 108-card deck. Shape marks help colour-blind players tell the colours apart.',
    number: 'Numbers 0–9',
    actions: 'Action cards',
    wilds: 'Wild cards',
    back: 'Card back',
    names: { skip: 'Skip', reverse: 'Reverse', draw2: 'Draw Two', wild: 'Wild', wild4: 'Wild Draw Four' },
  },
  rules: {
    title: 'UNO rules',
    draft: 'Draft text, to be proofread.',
    sections: [
      { h: 'Goal', p: ['Be the first to get rid of all your cards.'] },
      {
        h: 'The deck',
        p: [
          '108 cards in four colours (red, yellow, green, blue): one 0 and two each of 1–9 per colour, two Skip, Reverse and Draw Two per colour, plus four Wild and four Wild Draw Four cards.',
        ],
      },
      {
        h: 'Setup',
        p: [
          'Everyone gets 7 cards. The top card of the deck starts the discard pile. A Wild Draw Four is put back and another card is turned.',
          'If the first card is a Skip, Reverse, Draw Two or Wild, its effect applies to the first player.',
        ],
      },
      {
        h: 'Your turn',
        p: [
          'Play a card that matches the top card by colour, number or symbol, or play a Wild card.',
          'If you can’t or don’t want to play, draw one card. If it can be played, you may play it right away. Otherwise play passes on.',
        ],
      },
      {
        h: 'Action cards',
        p: [
          'Skip: the next player misses a turn.',
          'Reverse: the direction of play changes. With two players it works like Skip.',
          'Draw Two: the next player draws two cards and misses a turn. Draw Two cannot be stacked.',
          'Wild: you choose the colour play continues in.',
          'Wild Draw Four: you choose the colour, the next player draws four and misses a turn. You may only play it when you have no card of the active colour.',
        ],
      },
      {
        h: 'Challenging a Wild Draw Four',
        p: [
          'The player hit by a Wild Draw Four may challenge it. If the player who played it had a card of the active colour, they draw four instead. If not, the challenger draws six and misses a turn.',
        ],
      },
      {
        h: 'UNO',
        p: [
          'When you are down to one card, press “UNO”. If an opponent catches you before the next player moves, you draw two penalty cards.',
        ],
      },
      {
        h: 'End of the game',
        p: [
          'The first player with no cards wins and scores the cards left in other hands: numbers at face value, action cards 20, wild cards 50.',
        ],
      },
      {
        h: 'Turn timer',
        p: ['Each turn lasts 30 seconds. When time runs out, the player draws a card and play passes on.'],
      },
    ],
  },
  footer: {
    disclaimer: 'Unofficial fan project.',
  },
};

export default en;
