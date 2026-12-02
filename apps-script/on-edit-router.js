function onEdit(e) {
  const editContext = OnEditUtils.toSingleCellEditContextOrNull(e);
  if (!editContext) {
    return;
  }

  Logger.log(`Edited sheet: ${editContext.sheetName}`);
  const handlersBySheet = getOnEditHandlersBySheet();
  const sheetHandler = handlersBySheet[editContext.sheetName];
  if (!sheetHandler) {
    Logger.log(`No onEdit handler configured for sheet "${editContext.sheetName}" => Abort ❌`);
    return;
  }

  sheetHandler(editContext);
  Logger.log("Done 🏁");
}

function getOnEditHandlersBySheet() {
  return {
    [PrijmyAVydavkyHandlers.sheetName]: PrijmyAVydavkyHandlers.handleEdit,
    [PohladavkyAZavazkyHandlers.sheetName]: PohladavkyAZavazkyHandlers.handleEdit,
    // Add your next sheet here:
    // ["Another Sheet Name"]: handleAnotherSheetEdit,
  };
}
