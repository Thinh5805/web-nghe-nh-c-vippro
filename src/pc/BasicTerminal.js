import { BLOG_POSTS, SOUNDTRACKS, WORK_HISTORY } from '../data/content.js';

export class BasicTerminal {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx = this.canvas.getContext('2d');

    this.amberMode = false;
    this.focused = false;
    this.inputBuffer = '';
    this.lines = [];
    this.maxLines = 17;

    // Optional Snake mini-game mode on the Retro PC
    this.mode = 'shell'; // 'shell' | 'snake' | 'penguin'
    this.penguinTimer = 0;
    this.snake = null;

    this._bootBanner();
  }

  _bootBanner() {
    this.lines = [
      'FELIX-PC BIOS ROM v2.04 · 640K OK',
      'FELIX-BASIC Version 1.10 (C) 1991-2026',
      '62,464 Bytes free.',
      'Type HELP or FILES and press ENTER.',
      'Ok'
    ];
  }

  getPhosphorHex() {
    return this.amberMode ? '#ffb338' : '#39ff7a';
  }

  print(text = '') {
    const sublines = String(text).split('\n');
    for (const l of sublines) {
      this.lines.push(l.slice(0, 46));
      if (this.lines.length > this.maxLines) {
        this.lines.shift();
      }
    }
  }

  handleKeyDown(e) {
    if (this.mode === 'snake') {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'q') {
        this.mode = 'shell';
        this.print('BREAK IN 240');
        this.print('Ok');
        this.sound?.playPcBeep(440, 0.08);
        return true;
      }
      const map = {
        ArrowUp: [0, -1],
        w: [0, -1],
        ArrowDown: [0, 1],
        s: [0, 1],
        ArrowLeft: [-1, 0],
        a: [-1, 0],
        ArrowRight: [1, 0],
        d: [1, 0]
      };
      const dir = map[e.key];
      if (dir && this.snake) {
        if (dir[0] !== -this.snake.dx || dir[1] !== -this.snake.dy) {
          this.snake.nextDx = dir[0];
          this.snake.nextDy = dir[1];
        }
        e.preventDefault();
        return true;
      }
      return false;
    }

    if (this.mode === 'penguin') {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        this.mode = 'shell';
        this.print('Ok');
        return true;
      }
      return false;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      this.inputBuffer = this.inputBuffer.slice(0, -1);
      this.sound?.playKeyClick();
      return true;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      this.sound?.playKeyClick();
      const cmd = this.inputBuffer.trim();
      this.print(`> ${this.inputBuffer}`);
      this.inputBuffer = '';
      this.executeCommand(cmd);
      return true;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (this.inputBuffer.length < 36) {
        this.inputBuffer += e.key.toUpperCase();
        this.sound?.playKeyClick();
      }
      return true;
    }
    return false;
  }

  executeCommand(rawCmd) {
    const cmd = rawCmd.trim().toUpperCase();
    if (!cmd) {
      this.print('Ok');
      return;
    }

    if (cmd === 'HELP' || cmd === '?') {
      this.print('COMMANDS: FILES, ABOUT, WORK, POSTS');
      this.print('PENGUIN, SNAKE, MUSIC 1..3, AMBER, CLS');
      this.print('Ok');
    } else if (cmd === 'FILES' || cmd === 'DIR' || cmd === 'LS') {
      this.sound?.playFloppySeek();
      this.print('A:\\ VOLUME: BERLIN_96');
      this.print(' ABOUT   .BAS    2,048  09-27-26');
      this.print(' WORK    .TXT    4,096  10-12-26');
      this.print(' POSTS   .DOC    6,144  10-27-26');
      this.print(' PENGUIN .BAS    3,328  09-27-26');
      this.print(' SNAKE   .BAS    2,560  11-02-26');
      this.print('5 File(s)   51,200 Bytes free');
      this.print('Ok');
    } else if (cmd === 'ABOUT' || cmd === 'RUN ABOUT.BAS' || cmd === 'RUN ABOUT') {
      this.sound?.playPcBeep(784, 0.07);
      this.print('FELIX RIESEBERG');
      this.print('Engineering @ Anthropic (Claude).');
      this.print('Electron co-maintainer. Maker of');
      this.print('windows95, macintosh.js & Relic C99.');
      this.print('Some of it is on VHS.');
      this.print('Ok');
    } else if (cmd === 'WORK' || cmd === 'TYPE WORK.TXT') {
      WORK_HISTORY.forEach((w) => {
        this.print(`${w.company.padEnd(11)} ${w.period}`);
      });
      this.print('Ok');
    } else if (cmd === 'POSTS' || cmd === 'TYPE POSTS.DOC') {
      BLOG_POSTS.slice(0, 4).forEach((p, idx) => {
        this.print(`${idx + 1}. ${p.title.slice(0, 40)}`);
      });
      this.print('Ok');
    } else if (cmd === 'PENGUIN' || cmd === 'RUN PENGUIN.BAS' || cmd === 'RUN PENGUIN') {
      this.sound?.playFloppySeek();
      this.mode = 'penguin';
      this.penguinTimer = 0;
    } else if (cmd === 'SNAKE' || cmd === 'RUN SNAKE.BAS' || cmd === 'RUN SNAKE') {
      this.sound?.playPcBeep(660, 0.09);
      this._startSnake();
    } else if (cmd.startsWith('MUSIC') || cmd.startsWith('SOUND')) {
      const num = parseInt(cmd.replace(/\D/g, ''), 10) || 1;
      const idx = Math.max(0, Math.min(SOUNDTRACKS.length - 1, num - 1));
      this.sound?.selectTrack(idx);
      this.print(`PLAYING TRK 0${idx + 1}: ${SOUNDTRACKS[idx].title.toUpperCase()}`);
      this.print('Ok');
    } else if (cmd === 'AMBER' || cmd === 'COLOR AMBER') {
      this.amberMode = true;
      this.sound?.playPcBeep(520, 0.06);
      this.print('PHOSPHOR P3 AMBER ENABLED');
      this.print('Ok');
    } else if (cmd === 'GREEN' || cmd === 'COLOR GREEN') {
      this.amberMode = false;
      this.sound?.playPcBeep(620, 0.06);
      this.print('PHOSPHOR P1 GREEN ENABLED');
      this.print('Ok');
    } else if (cmd.startsWith('PRINT ')) {
      this.print(cmd.slice(6).replace(/^"|"$/g, ''));
      this.print('Ok');
    } else if (cmd === 'BEEP') {
      this.sound?.playPcBeep(880, 0.14);
      this.print('Ok');
    } else if (cmd === 'VER') {
      this.print('FELIX-BASIC v1.10 · ROM 1991/2026');
      this.print('Ok');
    } else if (cmd === 'CLS' || cmd === 'CLEAR') {
      this.lines = ['Ok'];
    } else {
      this.sound?.playPcBeep(220, 0.12);
      this.print('Syntax error (try HELP)');
      this.print('Ok');
    }
  }

  _startSnake() {
    this.mode = 'snake';
    this.snake = {
      cols: 26,
      rows: 17,
      body: [
        { x: 10, y: 8 },
        { x: 9, y: 8 },
        { x: 8, y: 8 }
      ],
      dx: 1,
      dy: 0,
      nextDx: 1,
      nextDy: 0,
      food: { x: 17, y: 8 },
      score: 0,
      stepAcc: 0,
      dead: false
    };
  }

  update(dt, elapsed) {
    const ctx = this.ctx;
    const fg = this.amberMode ? '#ffb338' : '#39ff7a';
    const dim = this.amberMode ? '#5c3b08' : '#0f4722';
    const bg = this.amberMode ? '#120c04' : '#06130a';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 480);

    // Outer phosphor border
    ctx.strokeStyle = dim;
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 600, 440);

    if (this.mode === 'snake' && this.snake) {
      this._renderSnake(ctx, dt, fg, dim);
    } else if (this.mode === 'penguin') {
      this._renderAsciiPenguin(ctx, dt, fg);
    } else {
      ctx.fillStyle = fg;
      ctx.font = 'bold 20px "JetBrains Mono", Consolas, monospace';
      this.lines.forEach((line, i) => {
        ctx.fillText(line, 36, 56 + i * 22);
      });

      const promptY = 56 + this.lines.length * 22;
      const blink = Math.floor(elapsed * 2.4) % 2 === 0;
      const cursor = blink ? '█' : ' ';
      ctx.fillText(`> ${this.inputBuffer}${cursor}`, 36, Math.min(438, promptY));
    }

    // Scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    for (let y = 0; y < 480; y += 4) {
      ctx.fillRect(0, y, 640, 2);
    }
  }

  _renderSnake(ctx, dt, fg, dim) {
    const s = this.snake;
    s.stepAcc += dt;
    if (!s.dead && s.stepAcc >= 0.13) {
      s.stepAcc = 0;
      s.dx = s.nextDx;
      s.dy = s.nextDy;
      const head = {
        x: (s.body[0].x + s.dx + s.cols) % s.cols,
        y: (s.body[0].y + s.dy + s.rows) % s.rows
      };
      if (s.body.some((seg) => seg.x === head.x && seg.y === head.y)) {
        s.dead = true;
        this.sound?.playPcBeep(160, 0.25);
      } else {
        s.body.unshift(head);
        if (head.x === s.food.x && head.y === s.food.y) {
          s.score += 10;
          this.sound?.playPcBeep(880, 0.06);
          s.food = {
            x: Math.floor(Math.random() * s.cols),
            y: Math.floor(Math.random() * s.rows)
          };
        } else {
          s.body.pop();
        }
      }
    }

    ctx.fillStyle = fg;
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    ctx.fillText(`SNAKE.BAS · SCORE: ${s.score} · [ARROWS] MOVE  [ESC] EXIT`, 36, 48);
    ctx.strokeStyle = dim;
    ctx.strokeRect(36, 64, s.cols * 21, s.rows * 21);

    ctx.fillStyle = fg;
    s.body.forEach((seg, i) => {
      ctx.fillRect(38 + seg.x * 21, 66 + seg.y * 21, i === 0 ? 18 : 16, i === 0 ? 18 : 16);
    });
    ctx.fillText('◆', 40 + s.food.x * 21, 82 + s.food.y * 21);

    if (s.dead) {
      ctx.fillText('GAME OVER — PRESS [ESC] FOR BASIC PROMPT', 92, 260);
    }
  }

  _renderAsciiPenguin(ctx, dt, fg) {
    this.penguinTimer += dt;
    const shift = Math.floor((this.penguinTimer * 12) % 30);
    const pad = ' '.repeat(shift);
    const art = [
      'PENGUIN.BAS — ENCOUNTERS AT THE END OF LOCALHOST',
      '',
      '       /\\             /\\          /\\      ',
      '      /  \\    /\\     /  \\   /\\   /  \\     ',
      '     /    \\  /  \\   /    \\ /  \\ /    \\    ',
      '────────────────────────────────────────────',
      `${pad}    _~_`,
      `${pad}   (o o)  -> 5,000 km`,
      `${pad}  /  V  \\`,
      `${pad} /(  _  )\\`,
      `${pad}   ^^ ^^`,
      '',
      '"Why does he march toward the mountains?"',
      '',
      'Press [ENTER] or [ESC] to return to BASIC.'
    ];
    ctx.fillStyle = fg;
    ctx.font = 'bold 18px "JetBrains Mono", monospace';
    art.forEach((line, idx) => {
      ctx.fillText(line, 36, 62 + idx * 25);
    });
  }
}
