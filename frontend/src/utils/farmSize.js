const DEFAULT_FARM_SIZE_ACRES = 5;
const FARM_SIZE_UNIT_PATTERN = /(?:acres?|hectares?|ha)\s*$/i;

export const formatFarmSize = (value, acreLabel = 'acres') => {
    const savedFarmSize = value == null ? '' : String(value).trim();
    const unitLabel = String(acreLabel || 'acres').trim();

    if (!savedFarmSize) return `${DEFAULT_FARM_SIZE_ACRES} ${unitLabel}`;

    return FARM_SIZE_UNIT_PATTERN.test(savedFarmSize) ||
        savedFarmSize.toLocaleLowerCase().endsWith(unitLabel.toLocaleLowerCase())
        ? savedFarmSize
        : `${savedFarmSize} ${unitLabel}`;
};
