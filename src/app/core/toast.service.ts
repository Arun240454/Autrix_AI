import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  show(message: string, opts: { action?: string; link?: string; kind?: 'success' | 'info' | 'warn' } = {}) {
    const ref = this.snack.open(message, opts.action ?? (opts.link ? 'View' : 'OK'), {
      duration: 3500,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      panelClass: ['toast', `toast-${opts.kind ?? 'success'}`],
    });
    if (opts.link) ref.onAction().subscribe(() => this.router.navigateByUrl(opts.link!));
  }
}
