export class BasicTerminal {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 640;
    this.canvas.height = 480;
    this.ctx = this.canvas.getContext('2d');
    this.amberMode = false;
  }

  getPhosphorHex() {
    return this.amberMode ? '#ffb338' : '#39ff7a';
  }

  update(dt, elapsed) {
    const ctx = this.ctx;
    const fg = '#39ff7a';
    const softFg = '#9effbe';
    const dim = '#135c2c';
    const bg = '#051209';

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 480);

    // Outer & inner retro phosphor CRT frame
    ctx.strokeStyle = dim;
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 600, 440);
    ctx.lineWidth = 1;
    ctx.strokeRect(28, 28, 584, 424);

    // Top terminal status header
    ctx.fillStyle = '#0c2916';
    ctx.fillRect(29, 29, 582, 42);
    ctx.fillStyle = fg;
    ctx.font = 'bold 17px "JetBrains Mono", Consolas, monospace';
    ctx.fillText('● SYSTEM INFO · BUITHINH STUDIO', 46, 56);

    const clock = new Date().toTimeString().slice(0, 8);
    ctx.textAlign = 'right';
    ctx.fillText(clock, 594, 56);
    ctx.textAlign = 'left';

    // Main message block — large, sharp Vietnamese typography
    ctx.save();
    ctx.shadowColor = 'rgba(57, 255, 122, 0.45)';
    ctx.shadowBlur = 10;

    ctx.fillStyle = softFg;
    ctx.font = '700 27px "Inter", "Segoe UI", sans-serif';
    ctx.fillText('Trang web được sáng tạo', 48, 138);
    ctx.fillText('và phát triển bởi', 48, 178);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 38px "JetBrains Mono", "Inter", sans-serif';
    ctx.fillText('buithinh', 48, 232);

    // Divider line
    ctx.fillStyle = 'rgba(57, 255, 122, 0.35)';
    ctx.fillRect(48, 260, 544, 2);

    ctx.fillStyle = fg;
    ctx.font = '600 24px "Inter", "Segoe UI", sans-serif';
    ctx.fillText('Để biết thêm thông tin chi tiết', 48, 308);
    ctx.fillText('hãy liên hệ instagram:', 48, 344);

    // Highlighted Instagram handle pill with blinking terminal cursor
    ctx.fillStyle = 'rgba(57, 255, 122, 0.14)';
    ctx.fillRect(48, 366, 330, 52);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 366, 330, 52);

    const blink = Math.floor(elapsed * 2.2) % 2 === 0 ? ' █' : '';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 28px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`@thinhh.25${blink}`, 68, 402);

    ctx.restore();

    // Subtle CRT scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < 480; y += 4) {
      ctx.fillRect(0, y, 640, 2);
    }
  }
}
