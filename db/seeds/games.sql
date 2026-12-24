-- Zonbify seed: curated quest games.
-- Part of the split Zonbify database scripts. Run files in order; see db/README.md.

BEGIN;

INSERT INTO games (slug, name, description, rules, game_type, difficulty, config, active, sort_order) VALUES
  (
    'quest-2048',
    '2048 Merge',
    'Slide numbered tiles, merge matching pairs and reach 2048 in as few moves as you can.',
    'Use arrow keys or swipe to slide all tiles. Equal tiles merge once per move. A new tile appears after each valid move. The run ends when no move is possible; the score is the sum of merged tiles.',
    '2048',
    'normal',
    '{"size":4,"target":2048,"spawnFourChance":0.1}'::jsonb,
    true,
    1
  ),
  (
    'tic-tac-toe',
    'Tic-Tac-Toe vs Sparky',
    'Play a quick deterministic game of tic-tac-toe against a simple in-app opponent.',
    'You are X and move first. Fill three cells in a row, column or diagonal before Sparky. Draws count as a completed run with a lower score than a win. Every move is checked against the seeded opponent.',
    'tic_tac_toe',
    'easy',
    '{"boardSize":3,"opponent":"simple","winScore":100,"drawScore":25}'::jsonb,
    true,
    2
  ),
  (
    'sliding-puzzle',
    'Slide Sprint',
    'Restore a shuffled 3 by 3 tile puzzle to its ordered state with the fewest moves.',
    'Slide one tile into the empty space per move using the arrow keys, swipe or tile buttons. The puzzle is solvable by construction from the seed. Fewer moves produce a higher score.',
    'sliding_puzzle',
    'normal',
    '{"size":3,"shuffleMoves":40,"scorePerMove":10}'::jsonb,
    true,
    3
  ),
  (
    'memory-match',
    'Memory Match',
    'Flip pairs of cards, remember their positions and clear the board in as few turns as possible.',
    'Flip two cards per turn. Matching pairs stay face up; mismatches turn face down. The board layout is generated from the server seed. Fewer turns produce a higher score.',
    'memory_match',
    'normal',
    '{"pairs":6,"scorePerTurn":15,"completionBonus":200}'::jsonb,
    true,
    4
  )
ON CONFLICT (slug) DO NOTHING;

COMMIT;
