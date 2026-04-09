import { LightningElement } from 'lwc';

const STEP_LABELS = ['Welcome', 'Select Metrics', 'Field Mapping', 'Set Targets', 'Generate'];
const STEP_SUBLABELS = ['Overview', 'Choose KPIs', 'Map Fields', 'Set Goals', 'Go Live'];

export default class Ceo_SetupWizard extends LightningElement {

    currentStep = 1;

    get currentStepLabel() {
        return STEP_LABELS[this.currentStep - 1];
    }

    get progressPercent() {
        return Math.round(((this.currentStep - 1) / 4) * 100);
    }

    get progressStyle() {
        return `width: ${this.progressPercent}%;`;
    }

    get stepDots() {
        return STEP_LABELS.map((label, idx) => {
            const step       = idx + 1;
            const isActive   = step === this.currentStep;
            const isCompleted = step < this.currentStep;

            return {
                step,
                label,
                sublabel:      STEP_SUBLABELS[idx],
                isCompleted,
                // Circle styling
                circleCss: `stepper-circle ${isCompleted ? 'stepper-circle--done' : ''} ${isActive ? 'stepper-circle--active' : ''} ${!isCompleted && !isActive ? 'stepper-circle--pending' : ''}`,
                // Connector line (hidden for step 1)
                connectorCss: `stepper-connector ${step === 1 ? 'stepper-connector--hidden' : ''} ${isCompleted ? 'stepper-connector--done' : ''}`,
                // Label
                labelCss: `stepper-label ${isActive ? 'stepper-label--active' : ''} ${isCompleted ? 'stepper-label--done' : ''}`
            };
        });
    }

    handleNext() {
        this.dispatchEvent(new CustomEvent('next'));
    }
}