/**
 * 60fps 自适应平滑打字机控制器（全站统一流式手感）：
 * - 基于 requestAnimationFrame 动态平滑释放字符，消除网络分片/SSE 突刺带来的卡顿感
 * - 自动保护 UTF-16 代理对，杜绝 Emoji 截半乱码
 * - 流结束后自动平滑加速收尾，并在最后一字吐完的同一帧触发 onDone（配合原子落位实现零闪烁）
 */

export interface SmoothTypewriterOptions {
  onUpdate: (visibleText: string) => void;
  onDone?: (fullText: string) => void;
  minCharsPerSec?: number;
  maxCharsPerSec?: number;
}

export class SmoothTypewriter {
  private raw = '';
  private shownLen = 0;
  private charAcc = 0;
  private lastTs = 0;
  private ended = false;
  private doneFired = false;
  private cancelled = false;
  private rafId: number | null = null;
  private onUpdate: (visibleText: string) => void;
  private onDone?: (fullText: string) => void;
  private minCps: number;
  private maxCps: number;

  constructor(opts: SmoothTypewriterOptions) {
    this.onUpdate = opts.onUpdate;
    this.onDone = opts.onDone;
    this.minCps = opts.minCharsPerSec ?? 42;
    this.maxCps = opts.maxCharsPerSec ?? 480;
  }

  get fullText(): string {
    return this.raw;
  }

  get visibleText(): string {
    return this.raw.slice(0, this.shownLen);
  }

  get isFinished(): boolean {
    return this.ended && this.shownLen >= this.raw.length;
  }

  push(chunk: string): void {
    if (!chunk || this.cancelled) return;
    this.raw += chunk;
    this.ensureLoop();
  }

  setFullText(text: string): void {
    if (this.cancelled) return;
    this.raw = text;
    if (this.shownLen > this.raw.length) {
      this.shownLen = this.raw.length;
      this.onUpdate(this.raw);
    } else if (this.shownLen < this.raw.length) {
      this.ensureLoop();
    }
  }

  finish(onDoneOverride?: (fullText: string) => void): void {
    if (this.cancelled) return;
    if (onDoneOverride) this.onDone = onDoneOverride;
    this.ended = true;
    if (this.shownLen >= this.raw.length) {
      this.fireDoneOnce();
    } else {
      this.ensureLoop();
    }
  }

  flushNow(): void {
    if (this.cancelled) return;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.shownLen = this.raw.length;
    this.onUpdate(this.raw);
    if (this.ended) this.fireDoneOnce();
  }

  cancel(): void {
    this.cancelled = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private fireDoneOnce(): void {
    if (this.doneFired || this.cancelled) return;
    this.doneFired = true;
    this.onDone?.(this.raw);
  }

  private ensureLoop(): void {
    if (this.rafId !== null || this.cancelled) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      if (this.cancelled) {
        this.rafId = null;
        return;
      }
      const dt = Math.min(64, Math.max(4, now - this.lastTs));
      this.lastTs = now;
      const backlog = this.raw.length - this.shownLen;

      if (backlog > 0) {
        const cps = this.ended
          ? Math.max(160, backlog * 11)
          : Math.min(this.maxCps, this.minCps + backlog * 5.2);
        this.charAcc += (cps * dt) / 1000;
        const step = Math.floor(this.charAcc);
        if (step >= 1) {
          this.charAcc -= step;
          let nextLen = Math.min(this.raw.length, this.shownLen + step);
          if (nextLen < this.raw.length) {
            const code = this.raw.charCodeAt(nextLen - 1);
            if (code >= 0xd800 && code <= 0xdbff) {
              nextLen = Math.min(this.raw.length, nextLen + 1);
            }
          }
          this.shownLen = nextLen;
          this.onUpdate(this.raw.slice(0, nextLen));
        }
        this.rafId = window.requestAnimationFrame(tick);
        return;
      }

      this.rafId = null;
      if (this.ended) {
        this.fireDoneOnce();
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }
}
