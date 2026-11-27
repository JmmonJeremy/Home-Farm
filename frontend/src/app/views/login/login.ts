import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

interface PwaInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login implements OnInit, OnDestroy {
  email = '';
  password = '';
  rememberMe = true;
  errorMessage = '';
  infoMessage = '';
  isLoggingIn = false;
  isAppInstalled = false;
  deviceType = 'device';
  showInstallInstructions = false;
  installInstructions = '';

  private deferredInstallPrompt: PwaInstallPromptEvent | null = null;
  private readonly rememberedEmailKey = 'homeGigRememberedEmail';

  private readonly onBeforeInstallPrompt = (event: Event): void => {
    event.preventDefault();

    this.deferredInstallPrompt = event as PwaInstallPromptEvent;
  };

  private readonly onAppInstalled = (): void => {
    this.isAppInstalled = true;
    this.showInstallInstructions = false;
    this.deferredInstallPrompt = null;
  };

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Check whether Home Gig is already running as an installed PWA.
    this.isAppInstalled =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;

    this.deviceType = this.detectDeviceType();

    // Listen for browser installation events.
    window.addEventListener(
      'beforeinstallprompt',
      this.onBeforeInstallPrompt
    );

    window.addEventListener(
      'appinstalled',
      this.onAppInstalled
    );

    // Remember Me functionality.
    const savedEmail = localStorage.getItem(this.rememberedEmailKey);

    if (savedEmail) {
      this.email = savedEmail;
      this.rememberMe = true;
    }
  }

  ngOnDestroy(): void {
    window.removeEventListener(
      'beforeinstallprompt',
      this.onBeforeInstallPrompt
    );

    window.removeEventListener(
      'appinstalled',
      this.onAppInstalled
    );
  }

  private detectDeviceType(): string {
    const userAgent = navigator.userAgent.toLowerCase();

    // Detect tablets first, including iPads.
    const isTablet =
      /ipad|tablet|kindle|silk|playbook/.test(userAgent) ||
      (userAgent.includes('android') && !userAgent.includes('mobile')) ||
      (navigator.platform === 'MacIntel' &&
        navigator.maxTouchPoints > 1);

    if (isTablet) {
      return 'tablet';
    }

    // Detect phones.
    const isPhone =
      /iphone|ipod|android.*mobile|windows phone/.test(userAgent);

    if (isPhone) {
      return 'phone';
    }

    // Everything else is treated as a computer.
    return 'computer';
  }

  async installHomeGig(): Promise<void> {
    this.showInstallInstructions = false;

    // Use the browser's native installation prompt when available.
    if (this.deferredInstallPrompt) {
      const installPrompt = this.deferredInstallPrompt;
      this.deferredInstallPrompt = null;

      try {
        await installPrompt.prompt();

        const choice = await installPrompt.userChoice;

        if (choice.outcome !== 'accepted') {
          this.showManualInstallInstructions();
        }
      } catch {
        this.showManualInstallInstructions();
      }

      return;
    }

    // Fall back to instructions when no native prompt is available.
    this.showManualInstallInstructions();
  }

  private showManualInstallInstructions(): void {
    const userAgent = navigator.userAgent.toLowerCase();

    const isAppleMobile =
      /iphone|ipad|ipod/.test(userAgent) ||
      (navigator.platform === 'MacIntel' &&
        navigator.maxTouchPoints > 1);

    if (isAppleMobile) {
      this.installInstructions =
        'On iPhone or iPad: Open Home Gig in Safari, tap the Share button, ' +
        'choose Add to Home Screen, then tap Add.';
    } else if (/android/.test(userAgent)) {
      this.installInstructions =
        'On Android: Open Home Gig in Chrome, tap the three-dot menu, ' +
        'then choose Install app or Add to Home screen.';
    } else {
      this.installInstructions =
        'On your computer: Open Home Gig in Chrome or Edge and look ' +
        'for the Install icon in the address bar or the Install option ' +
        'in the browser menu.';
    }

    this.showInstallInstructions = true;
  }

  onSubmit(): void {
    this.errorMessage = '';
    this.infoMessage = '';
    this.isLoggingIn = true;

    this.infoMessage = 'Logging in... Please wait.';

    this.authService.login(this.email, this.password).subscribe({
      next: (response) => {
        if (this.rememberMe) {
          localStorage.setItem(this.rememberedEmailKey, this.email);
        } else {
          localStorage.removeItem(this.rememberedEmailKey);
        }

        this.authService.saveToken(response.token);
        this.isLoggingIn = false;
        this.infoMessage = '';
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoggingIn = false;
        this.infoMessage = '';
        if (error.status === 401) {
          this.errorMessage = 'Invalid email or password';
        } else if (error.status === 0) {
          this.errorMessage =
            'Unable to connect to the server. Please try again.';
        } else {
          this.errorMessage =
            'The server is temporarily unavailable. Please try again.';
        }
      }
    });
  }

  onForgotPassword(event: Event): void {
    event.preventDefault();
    this.errorMessage = '';
    this.infoMessage = 'Password reset is not yet available. Please contact your administrator.';
  }

  onCreateAccount(event?: Event): void {
    event?.preventDefault();
    this.errorMessage = '';
    this.infoMessage = 'Account registration is not yet available.';
  }
}
