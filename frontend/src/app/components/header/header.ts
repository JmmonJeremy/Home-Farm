import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { CustomerService } from '../../services/customer.service';
import { SearchService } from '../../services/search.service';

@Component({
  selector: 'app-header',
  standalone: false,
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header implements OnInit, OnDestroy {
  infoMessage = '';
  searchText = '';
  showSearchCategories = false;
  customerCount: number | null = null;
readonly searchCategories = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Customers', path: '/customers' },
  { label: 'Products & Inv', path: '/products' },
  { label: 'Orders & Pymt', path: '/orders' },
  { label: 'Quick Sale', path: '/quick-sale' },
  { label: 'Reports', path: '/reports' }
];
  private readonly subscriptions = new Subscription();

  @ViewChild('appSearchInput') searchInput?: ElementRef<HTMLInputElement>;

  constructor(
    private authService: AuthService,
    private router: Router,
    private searchService: SearchService,
    private customerService: CustomerService
  ) {}

  ngOnInit(): void {
    this.searchText = this.searchService.query;

    if (this.router.url.split('?')[0] !== '/login') {
      this.loadCustomerCount();
    }

    this.subscriptions.add(
      this.searchService.query$.subscribe((query) => {
        this.searchText = query;
      })
    );

    this.subscriptions.add(
      this.router.events.subscribe((event) => {
        if (event instanceof NavigationEnd) {
          if (event.urlAfterRedirects.split('?')[0] !== '/login') {
            this.loadCustomerCount();
          } else {
            this.customerCount = null;
          }
          // Wait until Angular has finished rendering
          setTimeout(() => {
            const searchInputIsFocused =
              document.activeElement === this.searchInput?.nativeElement;

            if (searchInputIsFocused) {
              this.onSearchFocus();
            } else {
              this.showSearchCategories = false;
            }
          }, 0);
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private loadCustomerCount(): void {
    this.customerService.getCustomers().subscribe({
      next: (customers) => {
        this.customerCount = customers.length;
      },
      error: () => {
        this.customerCount = null;
      }
    });
  }

  onSearchInput(value: string): void {
    this.searchText = value;
    this.searchService.setQuery(value);
  }

  clearSearch(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.searchText = '';
    this.searchService.clearQuery();
    this.searchInput?.nativeElement.focus();
  }

  onSearchFocus(): void {
    this.showSearchCategories = this.showsSearchCategoryDropdown();
  }

  selectSearchCategory(path: string): void {
    this.showSearchCategories = false;
    const hasSearchText = this.searchText.trim().length > 0;

    this.router.navigate([path]).then(() => {
      setTimeout(() => {
        if (!this.searchInput) {
          return;
        }

        this.searchInput.nativeElement.focus();

        if (hasSearchText) {
          this.searchInput.nativeElement.setSelectionRange(
            this.searchInput.nativeElement.value.length,
            this.searchInput.nativeElement.value.length
          );
        }
      }, 0);
    });
  }

  showsSearchCategoryDropdown(): boolean {
    const url = this.router.url.split('?')[0];
    return url.startsWith('/dashboard') || url.startsWith('/reports');
  }

  get isProductFormPage(): boolean {
    const url = this.router.url.split('?')[0];
    return url === '/products/new' || /^\/products\/[^/]+\/edit$/.test(url);
  }

  get isCustomerFormPage(): boolean {
    const url = this.router.url.split('?')[0];
    return url === '/customers/new' || /^\/customers\/[^/]+\/edit$/.test(url);
  }

  get isOrderFormPage(): boolean {
    const url = this.router.url.split('?')[0];
    return url === '/orders/new' || /^\/orders\/[^/]+\/edit$/.test(url);
  }

  get isFormPage(): boolean {
    return this.isProductFormPage || this.isCustomerFormPage || this.isOrderFormPage;
  }

  get formBackLink(): string {
    if (this.isProductFormPage) {
      return '/products';
    }

    if (this.isCustomerFormPage) {
      return '/customers';
    }

    return '/orders';
  }

  get formBackLabel(): string {
    if (this.isProductFormPage) {
      return 'Products List';
    }

    if (this.isCustomerFormPage) {
      return 'Customers List';
    }

    return 'Orders List';
  }

  onProfileOption(event: MouseEvent, optionName: string): void {
    event.preventDefault();
    event.stopPropagation();
    this.infoMessage = `${optionName} is not yet available.`;
  }

  logout(event: MouseEvent): void {
    event.preventDefault();
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // This will clear the message when user clicks anywhere else on the page
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;

    if (!target?.closest('.profile-menu')) {
      this.infoMessage = '';
    }

    if (target && !target.closest('.search-box')) {
      this.showSearchCategories = false;
    }
  }
}
