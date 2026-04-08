import { LightningElement, track } from 'lwc';

export default class setupWizard extends LightningElement {

    currentStep = "1";

    @track setupData = {
        selectedMetrics: []
    };

    // Step getters
    get isStep1() {
        return this.currentStep === "1";
    }

    get isStep2() {
        return this.currentStep === "2";
    }

    get isFirstStep() {
        return this.currentStep === "1";
    }

    handleNext() {
        let step = parseInt(this.currentStep, 10);
        if (step < 5) {
            this.currentStep = (step + 1).toString();
        }
    }

    handleBack() {
        let step = parseInt(this.currentStep, 10);
        if (step > 1) {
            this.currentStep = (step - 1).toString();
        }
    }

    // Receive data from child
    handleMetricsUpdate(event) {
        this.setupData.selectedMetrics = event.detail;
    }
}