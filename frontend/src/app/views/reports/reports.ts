import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ReportService } from '../../services/report.service';

@Component({
  selector: 'app-reports',
  standalone: false,
  templateUrl: './reports.html',
  styleUrl: './reports.css',
})
export class Reports implements OnInit {
  spreadsheetReady = false;
  isGenerating = false;

  reportType = 'Orders & Payments + Quick Sales';
  format = 'CSV';
  reportSource = '';

  // Default report dates
  isLoadingDefaultDates = false;
  defaultDatesError = '';

  private defaultDatesRequestId = 0;

  startDate = '';
  endDate = '';
  generatedFileName = '';
  errorMessage = '';

  // Google Sheets connection
  googleConnected = false;
  isCheckingGoogleStatus = true;
  isConnectingGoogle = false;

  googleConnectionMessage = '';
  googleConnectionError = '';

  // Google Sheets export
  isExportingGoogleSheets = false;

  googleSpreadsheetUrl = '';
  googleSpreadsheetTitle = '';
  googleSpreadsheetOrderCount: number | null = null;
  googleSpreadsheetQuickSaleCount: number | null = null;
  googleSpreadsheetQuickSaleLineItemCount: number | null = null;
  exportedGoogleReportType = '';
  googleSheetsExportMessage = '';
  googleSheetsExportError = '';

  private csvBlob: Blob | null = null;

  constructor(private reportService: ReportService,  private route: ActivatedRoute, private router: Router) {}

  ngOnInit(): void {
    // Check whether Google authorization just completed.
    const connectionResult =
      this.route.snapshot.queryParamMap.get('googleConnection');

    if (connectionResult) {
      this.handleGoogleCallbackResult(connectionResult);

      // Remove the callback result from the browser URL.
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { googleConnection: null },
        queryParamsHandling: 'merge',
        replaceUrl: true
      });
    }
    // Initialize the report type and dates from navigation.
    this.initializeReportSelections();

    // Retrieve the current Google connection status.
    this.loadGoogleConnectionStatus();
  }

  private initializeReportSelections(): void {
    const params = this.route.snapshot.queryParamMap;

    const requestedReportType = params.get('reportType');
    const requestedSource = params.get('source');
    const requestedStartDate = params.get('startDate');
    const requestedEndDate = params.get('endDate');

    const validReportTypes = [
      'Orders & Payments',
      'Quick Sales',
      'Orders & Payments + Quick Sales'
    ];

    // Set the report type based on the page the user came from.
    if (
      requestedReportType &&
      validReportTypes.includes(requestedReportType)
    ) {
      this.reportType = requestedReportType;
    }

    this.reportSource = requestedSource || '';

    // Use the provided dates when navigating from Quick Sales.
    if (
      requestedStartDate &&
      this.isValidDateInput(requestedStartDate)
    ) {
      this.startDate = requestedStartDate;
    }

    if (
      requestedEndDate &&
      this.isValidDateInput(requestedEndDate)
    ) {
      this.endDate = requestedEndDate;
    }

    // Quick Sale entry defaults to the current month.
    if (
      this.reportSource === 'quick-sale' &&
      !this.startDate &&
      !this.endDate
    ) {
      const today = this.getTodayInputValue();

      this.startDate = `${today.substring(0, 7)}-01`;
      this.endDate = today;
    }

    // Dates supplied by Quick Sale navigation take priority.
    if (this.startDate && this.endDate) {
      return;
    }

    // If entering from the Quick Sale form, use the current month.
    if (this.reportSource === 'quick-sale') {
      const today = this.getTodayInputValue();

      this.startDate = `${today.substring(0, 7)}-01`;
      this.endDate = today;
      return;
    }

    // Otherwise, retrieve the first recorded entry from MongoDB.
    this.loadDefaultDates();
  }

  loadDefaultDates(): void {
    const requestId = ++this.defaultDatesRequestId;

    this.isLoadingDefaultDates = true;
    this.defaultDatesError = '';

    this.reportService.getReportDefaultDates(this.reportType).subscribe({
      next: (response) => {
        // Ignore an outdated request.
        if (requestId !== this.defaultDatesRequestId) {
          return;
        }

        this.startDate = response.startDate;

        // Use the browser's local date for "today".
        this.endDate = this.getTodayInputValue();

        this.isLoadingDefaultDates = false;
      },
      error: () => {
        if (requestId !== this.defaultDatesRequestId) {
          return;
        }

        this.defaultDatesError =
          'Unable to retrieve the default report dates. Please select the dates manually.';

        this.isLoadingDefaultDates = false;
      }
    });
  }

  onReportTypeChange(): void {
    // The report type has changed, so use its own default dates.
    this.reportSource = '';

    this.startDate = '';
    this.endDate = '';

    this.loadDefaultDates();
  }

  get startDateDefaultLabel(): string {
    if (this.reportType === 'Quick Sales') {
      if (this.reportSource === 'quick-sale-history') {
        return '(Default is the Past Quick Sales selection)';
      }

      if (this.reportSource === 'quick-sale') {
        return '(Default is the current month)';
      }
    }

    return '(Default is the first recorded entry)';
  }

  get endDateDefaultLabel(): string {
    if (this.reportType === 'Quick Sales') {
      if (this.reportSource === 'quick-sale-history') {
        return '(Default is the Past Quick Sales selection)';
      }

      if (this.reportSource === 'quick-sale') {
        return '(Default is the current month)';
      }
    }

    return "(Default is today's date)";
  }

  get googleSpreadsheetExportCountText(): string {
    const orders = this.googleSpreadsheetOrderCount ?? 0;
    const salesLineItems = this.googleSpreadsheetQuickSaleLineItemCount ?? 0;

    const salesText =
      `${salesLineItems} sales line ` +
      `${salesLineItems === 1 ? 'item' : 'items'}`;

    if (this.exportedGoogleReportType === 'Quick Sales') {
      return `${salesText} exported.`;
    }

    if (
      this.exportedGoogleReportType ===
      'Orders & Payments + Quick Sales'
    ) {
      return `${orders} ${orders === 1 ? 'order' : 'orders'} & ` +
            `${salesText} exported.`;
    }

    return `${orders} ${orders === 1 ? 'order' : 'orders'} exported.`;
  }

  onReportDateChange(): void {
    // Ignore any pending default-date response.
    this.defaultDatesRequestId++;
    this.isLoadingDefaultDates = false;
    this.defaultDatesError = '';
  }

  loadGoogleConnectionStatus(): void {
    this.isCheckingGoogleStatus = true;

    this.reportService.getGoogleConnectionStatus().subscribe({
      next: (response) => {
        this.googleConnected = response.connected;
        this.isCheckingGoogleStatus = false;
      },
      error: () => {
        this.googleConnectionError =
          'Unable to check Google account connection status.';

        this.isCheckingGoogleStatus = false;
      }
    });
  }

  connectGoogleAccount(): void {
    this.isConnectingGoogle = true;
    this.googleConnectionMessage = '';
    this.googleConnectionError = '';

    this.reportService.connectGoogleAccount().subscribe({
      next: (response) => {
        if (!response.authorizationUrl) {
          this.googleConnectionError =
            'Google authorization URL was not received.';

          this.isConnectingGoogle = false;
          return;
        }

        // Redirect the user to Google's authorization page.
        window.location.assign(response.authorizationUrl);
      },
      error: (error) => {
        this.googleConnectionError =
          error?.error?.message ||
          'Unable to connect your Google account.';

        this.isConnectingGoogle = false;
      }
    });
  }

  private handleGoogleCallbackResult(result: string): void {
    switch (result) {
      case 'connected':
        this.googleConnectionMessage =
          'Google account connected successfully.';
        break;

      case 'cancelled':
        this.googleConnectionMessage =
          'Google authorization was cancelled.';
        break;

      case 'error':
        this.googleConnectionError =
          'Google account connection could not be completed. Please try again.';
        break;

      default:
        this.googleConnectionError =
          'An unexpected Google authorization result was received.';
    }
  }

  exportForGoogleSheets(): void {
    if (this.isLoadingDefaultDates) {
      this.googleSheetsExportError =
        'Please wait for the default dates to load.';
      return;
    }

    // Make sure a Google account is connected.
    if (!this.googleConnected) {
      this.googleSheetsExportError =
        'Please connect your Google account before exporting.';

      return;
    }

    // Validate the selected date range.
    if (
      this.startDate &&
      this.endDate &&
      this.startDate > this.endDate
    ) {
      this.googleSheetsExportError =
        'Start date must be on or before end date.';

      return;
    }

    // Reset previous export information.
    this.isExportingGoogleSheets = true;

    this.googleSheetsExportMessage = '';
    this.googleSheetsExportError = '';

    this.googleSpreadsheetUrl = '';
    this.googleSpreadsheetTitle = '';
    this.googleSpreadsheetOrderCount = null;
    this.googleSpreadsheetQuickSaleCount = null;
    this.googleSpreadsheetQuickSaleLineItemCount = null;
    this.exportedGoogleReportType = '';

    // Request spreadsheet creation from the backend.
    this.reportService.createGoogleSpreadsheet(this.startDate, this.endDate, this.reportType).subscribe({
      next: (response) => {
        this.googleSpreadsheetUrl = response.spreadsheetUrl;
        this.googleSpreadsheetTitle = response.spreadsheetTitle;
        this.googleSpreadsheetOrderCount = response.orderCount;
        this.googleSpreadsheetQuickSaleCount = response.quickSaleCount;
        this.googleSpreadsheetQuickSaleLineItemCount = response.quickSaleLineItemCount;
        this.exportedGoogleReportType = response.reportType;
        this.googleSheetsExportMessage = 'Google Sheets spreadsheet created successfully.';
        this.isExportingGoogleSheets = false;
      },

      error: (error) => {
        this.googleSheetsExportError =
          error?.error?.message ||
          'Failed to create Google Sheets spreadsheet.';

        this.isExportingGoogleSheets = false;
      }
    });
  }

  generateSpreadsheet(): void {
    if (this.isLoadingDefaultDates) {
      this.errorMessage = 'Please wait for the default dates to load.';
      return;
    }

    if (this.startDate && this.endDate && this.startDate > this.endDate) {
      this.errorMessage = 'Start date must be on or before end date.';
      return;
    }

    this.isGenerating = true;
    this.errorMessage = '';
    this.spreadsheetReady = false;
    this.csvBlob = null;
    this.generatedFileName = '';

    this.reportService.generateOrdersPaymentsCsv(this.startDate, this.endDate, this.reportType).subscribe({
      next: (blob) => {
        this.csvBlob = blob;
        this.generatedFileName = this.buildFileName();
        this.spreadsheetReady = true;
        this.isGenerating = false;
      },
      error: () => {
        this.errorMessage = 'Failed to generate spreadsheet.';
        this.isGenerating = false;
      }
    });
  }

  downloadSpreadsheet(): void {
    if (!this.csvBlob) {
      return;
    }

    const url = window.URL.createObjectURL(this.csvBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = this.generatedFileName;
    anchor.click();
    window.URL.revokeObjectURL(url);
  }

  private buildFileName(): string {
    let prefix = 'Orders_Payments';

    if (this.reportType === 'Quick Sales') {
      prefix = 'Quick_Sales';
    } else if (this.reportType === 'Orders & Payments + Quick Sales') {
      prefix = 'Orders_Payments_Quick_Sales';
    }

    if (this.startDate && this.endDate) {
      return `Prefix_${this.startDate}_to_${this.endDate}.csv`;
    }

    if (this.startDate) {
      return `Prefix_from_${this.startDate}.csv`;
    }

    if (this.endDate) {
      return `Prefix_through_${this.endDate}.csv`;
    }

    return 'Prefix_All.csv';
  }

  private getTodayInputValue(): string {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private isValidDateInput(value: string): boolean {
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
