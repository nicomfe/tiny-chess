# Tiny Chess

Play with a friend or practice solo.

<style>
  .try-now {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 280px;
    height: 72px;
    padding: 0 48px;
    border-radius: 999px;
    color: #ffffff;
    font-family: ui-sans-serif, system-ui, sans-serif;
    font-size: 28px;
    font-weight: 700;
    line-height: 1;
    text-decoration: none;
    background-color: #111111;
    background-image: linear-gradient(
      110deg,
      #111111 0%,
      #111111 40%,
      #52525b 50%,
      #111111 60%,
      #111111 100%
    );
    background-size: 220% 100%;
    animation: try-now-sheen 2.4s linear infinite;
  }

  @keyframes try-now-sheen {
    from { background-position: 100% 0; }
    to { background-position: -120% 0; }
  }

  .readme-rule {
    width: min(640px, 92%);
    height: 10px;
    margin: 28px auto 8px;
    border: 0;
    border-radius: 999px;
    background: #111111;
  }
</style>

<p align="center">
  <a class="try-now" href="https://chess.thehype.nz" target="_blank" rel="noopener noreferrer">Try it now</a>
</p>

<hr class="readme-rule">

<p align="center">
  <img src="docs/images/home.png" alt="Tiny Chess home: create a game with a friend or play solo" width="420" />
</p>

<p align="center">
  <img src="docs/images/game.png" alt="A game in progress, with clocks, the board, and the move list" width="680" />
</p>

<p align="center">
  <a href="docs/deploy.md">Deploy Your Copy</a>
  ·
  <a href="docs/layout.md">Layout Arq</a>
</p>
