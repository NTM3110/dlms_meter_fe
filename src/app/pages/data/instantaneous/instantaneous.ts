import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBarModule, MatSnackBar } from '@angular/material/snack-bar';
import { MatDividerModule } from '@angular/material/divider';
import { MatTableModule } from '@angular/material/table';
import { DlmsService } from '../../../services/dlms.service';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-instantaneous',
  imports: [
    CommonModule,
    FormsModule,
    MatCardModule,
    MatSelectModule,
    MatButtonModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatProgressSpinnerModule,
    MatSnackBarModule,
    MatInputModule,
    MatIconModule,
    MatDividerModule,
    MatTableModule
  ],
  templateUrl: './instantaneous.html',
  styleUrl: './instantaneous.scss',
  providers: [DatePipe]
})
export class Instantaneous implements OnInit {
  meters: any[] = [];
  selectedMeasurementPoint: string | null = null;
  selectedDate: Date | null = new Date();

  loading = false;
  exporting = false;
  readingResult: any = null;

  // Table Data State
  displayedColumns: string[] = [];
  dataSource: any[] = [];
  isTableData = false;

  // Define if the currently displayed table is for the "Billing" (list of objects) or "Profile" (2D Array)
  tableMode: 'billing' | 'profile' | 'none' = 'none';

  constructor(
    private dlmsService: DlmsService,
    private snackBar: MatSnackBar,
    private datePipe: DatePipe,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.dlmsService.getMeters().subscribe({
      next: (res) => this.meters = res,
      error: (err) => console.log('Error loading meters', err)
    });
  }

  readBilling() {
    if (!this.selectedMeasurementPoint) {
      this.snackBar.open('Please select a meter first', 'Close', { duration: 3000 });
      return;
    }

    this.loading = true;
    this.readingResult = null;
    this.isTableData = false;
    this.tableMode = 'none';
    this.dataSource = [];
    this.displayedColumns = [];

    this.dlmsService.getInstantaneousData(this.selectedMeasurementPoint).subscribe({
      next: (res) => {
        this.readingResult = res;
        this.loading = false;

        // Parse instantaneous data array structure: { "data": [ { obis, description, value, unit } ] }
        if (res && res.data && Array.isArray(res.data) && res.data.length > 0) {
          this.isTableData = true;
          this.tableMode = 'billing';
          this.displayedColumns = ['obis', 'description', 'value', 'unit'];
          this.dataSource = res.data;
        }

        this.cdr.detectChanges();
        this.snackBar.open('Read billing success', 'Close', { duration: 3000 });
      },
      error: (err) => {
        this.loading = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error reading meter', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  readProfile() {
    if (!this.selectedMeasurementPoint || !this.selectedDate) {
      this.snackBar.open('Please select a meter and a date', 'Close', { duration: 3000 });
      return;
    }

    const formattedDate = this.datePipe.transform(this.selectedDate, 'yyyy-MM-dd') || '';

    this.loading = true;
    this.readingResult = null;
    this.isTableData = false;
    this.tableMode = 'none';
    this.dataSource = [];
    this.displayedColumns = [];

    this.dlmsService.getProfileData(this.selectedMeasurementPoint, formattedDate).subscribe({
      next: (res) => {
        this.readingResult = res;
        this.loading = false;

        // Extract profile table data if the response matches the new structure {"source": "...", "data": {"data": [...]}}
        if (res && res.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
          this.isTableData = true;
          this.tableMode = 'profile';
          const rows = res.data.data;

          // Generate column headers based on position/length of the first row
          // Assuming Column 0 is Date, Column 1 is Name, Column 2+ are individual values
          this.displayedColumns = rows[0].map((_: any, index: number) => `col_${index}`);

          // Map each array row into an object with matching column keys for Material Table
          this.dataSource = rows.map((rowArray: any[]) => {
            let rowObj: any = {};
            rowArray.forEach((val, index) => {
              rowObj[`col_${index}`] = val;
            });
            return rowObj;
          });
        }

        this.snackBar.open('Read profile success', 'Close', { duration: 3000 });
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error reading profile', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  exportCsv() {
    if (!this.selectedMeasurementPoint || !this.selectedDate) {
      this.snackBar.open('Please select a meter and a date', 'Close', { duration: 3000 });
      return;
    }

    const formattedDate = this.datePipe.transform(this.selectedDate, 'yyyy-MM-dd') || '';

    this.exporting = true;
    this.dlmsService.exportProfileCsv(this.selectedMeasurementPoint, formattedDate).subscribe({
      next: (blob) => {
        this.exporting = false;
        this.cdr.detectChanges();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Profile_${this.selectedMeasurementPoint}_${formattedDate}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.snackBar.open('CSV Exported Successfully!', 'Close', { duration: 3000 });
      },
      error: (err) => {
        this.exporting = false;
        this.cdr.detectChanges();
        this.snackBar.open('Error exporting CSV', 'Close', { duration: 3000 });
        console.error(err);
      }
    });
  }

  getTimeLabel(index: number): string {
    if (index <= 1) return '';
    const totalMinutes = (index - 2) * 30;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}:${minutes === 0 ? '00' : minutes}`;
  }
}
