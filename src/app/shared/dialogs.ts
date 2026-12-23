import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

export interface ConfirmData {
  title: string;
  message: string;
  confirm?: string;
  icon?: string;
  /** When set, shows a comment box; its value is returned. */
  commentLabel?: string;
  commentRequired?: boolean;
  tone?: 'primary' | 'warn';
}

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, FormsModule],
  template: `
    <h2 mat-dialog-title class="dialog-title">@if (data.icon) { <mat-icon>{{ data.icon }}</mat-icon> }{{ data.title }}</h2>
    <mat-dialog-content>
      <p class="dialog-message">{{ data.message }}</p>
      @if (data.commentLabel) {
        <mat-form-field appearance="outline" class="full">
          <mat-label>{{ data.commentLabel }}</mat-label>
          <textarea matInput rows="3" [(ngModel)]="comment" cdkFocusInitial></textarea>
        </mat-form-field>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button [mat-dialog-close]="undefined">Cancel</button>
      <button mat-flat-button [class.btn-warn]="data.tone === 'warn'" [disabled]="data.commentRequired && !comment.trim()" [mat-dialog-close]="{ comment }">
        {{ data.confirm ?? 'Confirm' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class ConfirmDialog {
  readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
  comment = '';
}

/** Streams a scripted text with a typing effect. Used by "Explain this chart" etc. */
@Component({
  selector: 'app-explain-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title class="dialog-title"><mat-icon class="ai-icon">auto_awesome</mat-icon>{{ data.title }}</h2>
    <mat-dialog-content>
      <span class="badge badge--ai">Demo AI – scripted answer</span>
      <div class="stream" aria-live="polite">
        @for (p of shown(); track $index) { <p>{{ p }}</p> }
        @if (typing()) { <span class="caret"></span> }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-flat-button mat-dialog-close>Got it</button></mat-dialog-actions>
  `,
})
export class ExplainDialog {
  readonly data = inject<{ title: string; paragraphs: string[] }>(MAT_DIALOG_DATA);
  readonly shown = signal<string[]>([]);
  readonly typing = signal(true);

  constructor() {
    const stop = streamText(this.data.paragraphs, (parts) => this.shown.set(parts), () => this.typing.set(false));
    inject(DestroyRef).onDestroy(stop);
  }
}

/** Reveal paragraphs word by word. Returns a cancel function. */
export function streamText(paragraphs: string[], onUpdate: (parts: string[]) => void, onDone: () => void, speedMs = 22): () => void {
  const words = paragraphs.map((p) => p.split(' '));
  let pi = 0;
  let wi = 0;
  const out: string[] = [];
  const timer = setInterval(() => {
    if (pi >= words.length) { clearInterval(timer); onDone(); return; }
    wi = Math.min(wi + 2, words[pi].length);
    out[pi] = words[pi].slice(0, wi).join(' ');
    onUpdate([...out]);
    if (wi >= words[pi].length) { pi++; wi = 0; }
  }, speedMs);
  return () => clearInterval(timer);
}
