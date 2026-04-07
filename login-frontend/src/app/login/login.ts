import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private fb = inject(FormBuilder);
  private http = inject(HttpClient);
  private router = inject(Router);

  isLoading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');
  showPassword = signal(false);
  currentView = signal<'login' | 'forgot' | 'verify' | 'reset'>('login');

  // ── FORMULARIOS ──────────────────────────────────────────────
  loginForm: FormGroup = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
    rememberMe: [false]
  });

  forgotForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]]
  });

  verifyForm: FormGroup = this.fb.group({
    code: ['', [
      Validators.required,
      Validators.minLength(6),
      Validators.maxLength(6),
      Validators.pattern('^[0-9]*$')
    ]]
  });

  resetForm: FormGroup = this.fb.group({
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required]
  }, { validators: this.passwordsMatch });

  // ── HELPERS DE ESTADO ─────────────────────────────────────────
  startLoading() {
    this.isLoading.set(true);
    this.errorMessage.set('');
  }

  stopLoading() {
    this.isLoading.set(false);
  }

  // ── VALIDADOR PERSONALIZADO ───────────────────────────────────
  passwordsMatch(group: FormGroup) {
    const nueva = group.get('newPassword')?.value;
    const confirmar = group.get('confirmPassword')?.value;
    return nueva === confirmar ? null : { mismatch: true };
  }

  // ── GETTERS ───────────────────────────────────────────────────
  get loginForm_username() { return this.loginForm.get('username'); }
  get loginForm_password() { return this.loginForm.get('password'); }
  get forgotForm_email()   { return this.forgotForm.get('email'); }
  get verifyForm_code()    { return this.verifyForm.get('code'); }
  get resetForm_new()      { return this.resetForm.get('newPassword'); }
  get resetForm_confirm()  { return this.resetForm.get('confirmPassword'); }

  // ── UI ────────────────────────────────────────────────────────
  togglePassword() {
    this.showPassword.update(v => !v);
  }

  setView(view: 'login' | 'forgot' | 'verify' | 'reset') {
    this.currentView.set(view);
    this.errorMessage.set('');
    this.successMessage.set('');

    // limpiar formularios
    this.loginForm.reset();
    this.forgotForm.reset();
    this.verifyForm.reset();
    this.resetForm.reset();
  }

  // ── LOGIN ─────────────────────────────────────────────────────
  onSubmit() {
    if (this.loginForm.invalid) return;

    this.startLoading();

    const { username, password, rememberMe } = this.loginForm.value;

    this.http.post<any>('http://localhost:8000/api/login/', {
      username,
      password,
      remember_me: rememberMe
    }).subscribe({
      next: (response) => {
        localStorage.setItem('access_token', response.access);
        localStorage.setItem('refresh_token', response.refresh);
        this.stopLoading();
        this.router.navigate(['/home']);
      },
      error: () => {
        this.stopLoading();
        this.errorMessage.set('Usuario o contraseña incorrectos.');
      }
    });
  }

  // ── FORGOT PASSWORD ───────────────────────────────────────────
  onForgotSubmit() {
    if (this.forgotForm.invalid) return;

    this.startLoading();

    const { email } = this.forgotForm.value;

    this.http.post<any>('http://localhost:8000/api/forgot-password/', {
      email
    }).subscribe({
      next: () => {
        this.stopLoading();
        localStorage.setItem('reset_email', email);
        this.setView('verify');
      },
      error: (err) => {
        this.stopLoading();
        this.errorMessage.set(
          err.error?.email?.[0] || 'No se pudo enviar el código.'
        );
      }
    });
  }

  // ── VERIFY OTP ────────────────────────────────────────────────
  onVerifySubmit() {
    if (this.verifyForm.invalid) return;

    const email = localStorage.getItem('reset_email');

    if (!email) {
      this.errorMessage.set('Sesión expirada. Volvé a intentar.');
      this.setView('forgot');
      return;
    }

    this.startLoading();

    const { code } = this.verifyForm.value;

    this.http.post<any>('http://localhost:8000/api/verify-otp/', {
      email,
      code
    }).subscribe({
      next: () => {
        this.stopLoading();
        localStorage.setItem('reset_code', code);
        this.setView('reset');
      },
      error: () => {
        this.stopLoading();
        this.errorMessage.set('Código inválido o expirado.');
      }
    });
  }

  // ── RESET PASSWORD ────────────────────────────────────────────
  onResetSubmit() {
    if (this.resetForm.invalid) return;

    const email = localStorage.getItem('reset_email');
    const code = localStorage.getItem('reset_code');

    if (!email || !code) {
      this.errorMessage.set('Sesión expirada. Volvé a intentar.');
      this.setView('forgot');
      return;
    }

    this.startLoading();

    const { newPassword, confirmPassword } = this.resetForm.value;

    this.http.post<any>('http://localhost:8000/api/reset-password/', {
      email,
      code,
      new_password: newPassword,
      confirm_password: confirmPassword
    }).subscribe({
      next: () => {
        this.stopLoading();
        localStorage.removeItem('reset_email');
        localStorage.removeItem('reset_code');

        this.successMessage.set('¡Contraseña actualizada! Ya podés iniciar sesión.');
        setTimeout(() => this.setView('login'), 2500);
      },
      error: () => {
        this.stopLoading();
        this.errorMessage.set('No se pudo restablecer la contraseña.');
      }
    });
  }
}