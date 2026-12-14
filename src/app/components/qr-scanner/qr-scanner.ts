
import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild
} from '@angular/core';

@Component({
  selector: 'app-qr-scanner',
  standalone: true,
  imports: [],
  templateUrl: './qr-scanner.html',
  styleUrl: './qr-scanner.scss'
})
export class QrScanner implements AfterViewInit {

  @ViewChild('qrInput')
  qrInput?: ElementRef<HTMLInputElement>;

  @Input()
  scanType: 'testing' | 'wooden' = 'testing';

  @Output()
  scanned = new EventEmitter<string>();

  @Output()
  closed = new EventEmitter<void>();

  @Output()
  goWooden = new EventEmitter<void>();

  scannedData = '';

  extractedDrumNumber = '';

  errorMessage = '';

  statusMessage = '';

  /*
   * INITIALIZE INPUT
   */
  ngAfterViewInit(): void {
    this.focusInput();
  }

  /*
   * FOCUS INPUT
   */
  private focusInput(): void {
    setTimeout(() => {
      if (!this.scannedData) {
        this.qrInput?.nativeElement.focus();
      }
    }, 100);
  }

  /*
   * HARDWARE QR SCANNER
   * Scanner works like a keyboard.
   * Enter processes the scanned data.
   */
  onScannerEnter(event: Event): void {

    event.preventDefault();

    const input = event.target as HTMLInputElement;

    const data = input.value.trim();

    if (!data || this.scannedData) {
      return;
    }

    this.errorMessage = '';

    this.statusMessage = 'Processing QR code...';

    this.processQrData(data);

    // Allow scanning again if extraction fails.
    if (!this.scannedData) {
      input.value = '';

      this.statusMessage = 'Ready for another scan.';

      this.focusInput();
    }
  }

  /*
   * PROCESS QR DATA
   */
  processQrData(data: string): void {

    if (!data || !data.trim()) {
      return;
    }

    if (this.scannedData) {
      return;
    }

    data = data.trim();

    console.log('==============================');
    console.log('RAW QR DATA:', data);
    console.log('QR DATA LENGTH:', data.length);
    console.log('SCAN TYPE:', this.scanType);
    console.log('==============================');

    let number: string | null = null;

    if (this.scanType === 'testing') {

      number = this.extractTestingLabelNumber(data);

    } else {

      number = this.extractWoodenFactoryNumber(data);

    }

    /*
     * EXTRACTION FAILED
     */
    if (!number) {

      this.errorMessage =
        this.scanType === 'testing'
          ? 'QR detected, but no Testing Label Drum Number was found.'
          : 'QR detected, but no Wooden Factory Drum Number was found.';

      this.statusMessage = 'Please scan again.';

      console.warn(
        'QR detected but Drum Number extraction failed:',
        data
      );

      return;
    }

    /*
     * SAVE RESULT
     */
    this.scannedData = data;

    this.extractedDrumNumber = number;

    this.errorMessage = '';

    this.statusMessage = 'QR scanned successfully.';

    console.log(
      'Extracted Drum Number:',
      this.extractedDrumNumber
    );

    /*
     * SEND EXTRACTED NUMBER TO PARENT
     */
    this.scanned.emit(this.extractedDrumNumber);
  }

  /*
   * TESTING LABEL EXTRACTION
   *
   * Q-30857
   * Drum Number: Q-30857
   * ABC Q-30857 XYZ
   *
   * Returns: Q-30857
   */
  extractTestingLabelNumber(data: string): string | null {

    const match = data.match(
      /(?:Drum\s*Number|Dr)\s*:\s*([A-Z]-?\d{5})/i
    );

    if (!match) {
      return null;
    }

    return match[1];
  }

  /*
   * WOODEN FACTORY EXTRACTION
   *
   * R-30857-26
   * SER-R-30857-26
   *
   * Returns: R-30857
   */
  extractWoodenFactoryNumber(data: string): string | null {

    const match = data.match(
      /(?:SER-|DrNumber-\s*:?\s*)([A-Z])-(\d{5})(?:-26)?/i
    );

    if (!match) {
      return null;
    }

    return `${match[1]}-${match[2]}`;
  }

  /*
   * GO TO WOODEN FACTORY
   */
  goToWooden(): void {

    if (
      this.scanType !== 'testing' ||
      !this.extractedDrumNumber
    ) {
      return;
    }

    console.log(
      'Testing Number:',
      this.extractedDrumNumber
    );

    /*
     * CHANGE STEP
     */
    this.scanType = 'wooden';

    /*
     * CLEAR PREVIOUS RESULT
     */
    this.scannedData = '';

    this.extractedDrumNumber = '';

    this.errorMessage = '';

    this.statusMessage =
      'Ready for Wooden Factory QR code.';

    /*
     * NOTIFY PARENT
     */
    this.goWooden.emit();

    /*
     * FOCUS NEW INPUT
     */
    this.focusInput();
  }

  /*
   * CLOSE SCANNER
   */
  closeScanner(): void {
    this.closed.emit();
  }

onScannerNext(): void {
  const input = this.qrInput?.nativeElement;

  if (!input) {
    return;
  }

  const data = input.value.trim();

  if (!data) {
    this.errorMessage = 'Please scan a QR code first.';
    input.focus();
    return;
  }

  this.errorMessage = '';

  this.processQrData(data);

  if (!this.scannedData) {
    input.value = '';
    input.focus();
  }
}

}
