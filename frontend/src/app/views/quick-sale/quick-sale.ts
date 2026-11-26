import { Component, OnInit } from '@angular/core';
import { ProductService } from '../../services/product.service';
import { QuickSaleService, QuickSaleHistoryItem, QuickSaleYearlyTotal } from '../../services/quick-sale.service';
import { Router } from '@angular/router';

interface QuickSaleProduct {
  _id: string;
  name: string;
  price: number;
}

@Component({
  selector: 'app-quick-sale',
  standalone: false,
  templateUrl: './quick-sale.html',
  styleUrl: './quick-sale.css'
})
export class QuickSale implements OnInit {
  products: QuickSaleProduct[] = [];

  // Past Quick Sales view
  showHistory = false;

  appliedHistoryStartDate = '';
  appliedHistoryEndDate = '';

  historyStartDate = '';
  historyEndDate = '';

  historyItems: QuickSaleHistoryItem[] = [];
  historyTotalReceived = 0;
  historyTotalQuantitySold = 0;

  yearlyTotals: QuickSaleYearlyTotal[] = [];
  selectedYear: number | null = null;

  isLoadingHistory = false;
  isLoadingYearlyTotals = false;

  historyErrorMessage = '';

  isLoadingProducts = false;
  isSubmitting = false;

  errorMessage = '';
  successMessage = '';

  quickSale = {
    datePurchased: '',
    productId: '',
    quantity: 1,
    unitPrice: null as number | null
  };

  constructor(
    private productService: ProductService,
    private quickSaleService: QuickSaleService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.quickSale.datePurchased = this.getTodayInputValue();
    this.loadProducts();
  }

  // Determines whether the user has selected a different date range.
  get hasUnappliedHistoryDateChanges(): boolean {
    return (
      this.historyStartDate !== this.appliedHistoryStartDate ||
      this.historyEndDate !== this.appliedHistoryEndDate
    );
  }

  // Determines whether the selected dates represent the current month.
  get isCurrentMonthSelected(): boolean {
    const today = this.getTodayInputValue();
    const currentMonthStart = `${today.substring(0, 7)}-01`;

    return (
      this.historyStartDate === currentMonthStart &&
      this.historyEndDate === today
    );
  }

  loadProducts(): void {
    this.isLoadingProducts = true;

    this.productService.getProducts().subscribe({
      next: (products) => {
        this.products = products;
        this.isLoadingProducts = false;
      },
      error: () => {
        this.errorMessage = 'Failed to load products.';
        this.isLoadingProducts = false;
      }
    });
  }

  onProductChange(): void {
    const selectedProduct = this.products.find(
      product => product._id === this.quickSale.productId
    );

    this.quickSale.unitPrice = selectedProduct
      ? selectedProduct.price
      : null;
  }

  get totalReceived(): number {
    const quantity = Number(this.quickSale.quantity);
    const unitPrice = Number(this.quickSale.unitPrice);

    if (
      !Number.isFinite(quantity) ||
      !Number.isFinite(unitPrice) ||
      quantity < 1 ||
      unitPrice < 0 ||
      this.quickSale.unitPrice === null
    ) {
      return 0;
    }

    return Math.round(quantity * unitPrice * 100) / 100;
  }

  onSubmit(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.isValidDate(this.quickSale.datePurchased)) {
      this.errorMessage = 'Please enter a valid Date Purchased.';
      return;
    }

    if (!this.quickSale.productId) {
      this.errorMessage = 'Please select an item sold.';
      return;
    }

    if (!Number.isInteger(Number(this.quickSale.quantity)) ||
        Number(this.quickSale.quantity) < 1) {
      this.errorMessage = 'Number Sold must be a positive whole number.';
      return;
    }

    if (
      this.quickSale.unitPrice === null ||
      !Number.isFinite(Number(this.quickSale.unitPrice)) ||
      Number(this.quickSale.unitPrice) < 0 ||
      !Number.isInteger(
        Number((Number(this.quickSale.unitPrice) * 100).toFixed(6))
      )
    ) {
      this.errorMessage =
        'Money Received must be a valid amount with no more than two decimal places.';
      return;
    }

    this.isSubmitting = true;

    this.quickSaleService.createQuickSale({
      datePurchased: this.quickSale.datePurchased,
      productId: this.quickSale.productId,
      quantity: Number(this.quickSale.quantity),
      unitPrice: Number(this.quickSale.unitPrice)
    }).subscribe({
      next: (response) => {
        this.successMessage =
          `Quick Sale ${response.quickSale.orderNumber} recorded successfully.`;

        this.resetForm();
        this.isSubmitting = false;
      },
      error: (error) => {
        this.errorMessage =
          error?.error?.message || 'Failed to record Quick Sale.';

        this.isSubmitting = false;
      }
    });
  }


  // Switch from the entry form to Past Quick Sales.
  showPastQuickSales(): void {
    this.showHistory = true;
    this.historyErrorMessage = '';

    this.resetHistoryToCurrentMonth();
    this.loadYearlyTotals();
  }

  // Switch back to the Quick Sale entry form.
  showNewQuickSale(): void {
    this.showHistory = false;
    this.historyErrorMessage = '';
  }

  // Reset the history dates to the current month.
  resetHistoryToCurrentMonth(): void {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');

    this.historyStartDate = `${year}-${month}-01`;
    this.historyEndDate = this.getTodayInputValue();

    this.loadQuickSaleHistory();
  }

  // Retrieve Quick Sales for the selected date range.
  loadQuickSaleHistory(): void {
    this.historyErrorMessage = '';

    if (
      !this.isValidDate(this.historyStartDate) ||
      !this.isValidDate(this.historyEndDate)
    ) {
      this.historyErrorMessage =
        'Please select a valid start and end date.';
      return;
    }

    if (this.historyStartDate > this.historyEndDate) {
      this.historyErrorMessage =
        'Start date must be on or before end date.';
      return;
    }

    this.isLoadingHistory = true;

    // Clear results so an old date range isn't shown as current.
    this.historyItems = [];
    this.historyTotalReceived = 0;
    this.historyTotalQuantitySold = 0;

    const requestedStartDate = this.historyStartDate;
    const requestedEndDate = this.historyEndDate;

    this.quickSaleService.getQuickSaleHistory(
      requestedStartDate,
      requestedEndDate
    ).subscribe({
      next: (response) => {
        this.historyItems = response.sales;
        this.historyTotalReceived = response.totalReceived;
        this.historyTotalQuantitySold = response.totalQuantitySold;

        this.appliedHistoryStartDate = requestedStartDate;
        this.appliedHistoryEndDate = requestedEndDate;

        this.isLoadingHistory = false;
      },
      error: (error) => {
        this.historyErrorMessage =
          error?.error?.message ||
          'Failed to load Past Quick Sales.';

        this.isLoadingHistory = false;
      }
    });
  }

  // Retrieve yearly totals independent of the selected date range.
  loadYearlyTotals(): void {
    this.isLoadingYearlyTotals = true;

    this.quickSaleService.getQuickSaleYearlyTotals().subscribe({
      next: (response) => {
        this.yearlyTotals = response.yearlyTotals;

        // Default to the latest year containing Quick Sales.
        this.selectedYear = response.latestYear;

        this.isLoadingYearlyTotals = false;
      },
      error: () => {
        this.historyErrorMessage =
          'Failed to load Quick Sale yearly totals.';

        this.isLoadingYearlyTotals = false;
      }
    });
  }

  // Retrieve the total for the year selected in the dropdown.
  get selectedYearTotal(): number {
    const yearlyTotal = this.yearlyTotals.find(
      item => item.year === Number(this.selectedYear)
    );

    return yearlyTotal?.totalReceived ?? 0;
  }

  exportSpreadsheet(): void {
    let startDate: string;
    let endDate: string;

    if (this.showHistory) {
      // Use the date range of the currently displayed Quick Sales.
      startDate = this.appliedHistoryStartDate;
      endDate = this.appliedHistoryEndDate;

      if (!startDate || !endDate || this.isLoadingHistory) {
        this.historyErrorMessage =
          'Please wait for the Quick Sales history to finish loading.';
        return;
      }
    } else {
      // Default to the current month from the Quick Sale entry form.
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, '0');

      startDate = `${year}-${month}-01`;
      endDate = this.getTodayInputValue();
    }

    this.router.navigate(['/reports'], {
      queryParams: {
        reportType: 'Quick Sales',
        startDate,
        endDate,
        source: this.showHistory ? 'quick-sale-history' : 'quick-sale'
      }
    });
  }

  resetForm(): void {
    this.quickSale = {
      datePurchased: this.getTodayInputValue(),
      productId: '',
      quantity: 1,
      unitPrice: null
    };
  }

  private getTodayInputValue(): string {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }
}