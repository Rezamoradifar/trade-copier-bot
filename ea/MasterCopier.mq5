//+------------------------------------------------------------------+
//| MasterCopier.mq5                                                 |
//| Attach to the signal-provider's chart. Detects position open,    |
//| close and SL/TP modify, and POSTs each as a signal to the        |
//| backend (POST /api/signals). See ea/README.md for setup.         |
//+------------------------------------------------------------------+
#property copyright "trade-copier-bot"
#property strict
#include "JsonLite.mqh"

input string ApiBaseUrl   = "https://your-api-domain.example.com"; // Backend base URL (no trailing slash)
input string MasterApiKey = "";                                     // Must match MASTER_API_KEY in the backend's .env

int OnInit()
{
   if(StringLen(MasterApiKey) == 0)
   {
      Print("MasterCopier: MasterApiKey is empty - signals will be rejected by the backend.");
   }
   Print("MasterCopier: initialized, watching this account's trades.");
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
}

// Builds and sends one signal payload. action is "open", "modify" or "close".
void SendSignal(const string action, const long masterTicket, const string symbol,
                 const string side, const double volume, const double price,
                 const double sl, const double tp, const string comment)
{
   if(StringLen(ApiBaseUrl) == 0) return;

   string url = ApiBaseUrl + "/api/signals";
   string headers = "Content-Type: application/json\r\nx-master-key: " + MasterApiKey + "\r\n";

   string body = StringFormat(
      "{\"masterTicket\":%I64d,\"action\":\"%s\",\"symbol\":\"%s\",\"side\":\"%s\"," +
      "\"volume\":%.2f,\"price\":%.5f,\"sl\":%.5f,\"tp\":%.5f,\"comment\":\"%s\",\"eaTimestamp\":%I64d}",
      masterTicket, action, symbol, side, volume, price, sl, tp, JsonEscape(comment),
      (long)(TimeCurrent()) * 1000
   );

   uchar data[];
   StringToCharArray(body, data, 0, StringLen(body));
   uchar result[];
   string resultHeaders;

   int status = WebRequest("POST", url, headers, 5000, data, result, resultHeaders);
   if(status == -1)
   {
      Print("MasterCopier: WebRequest failed (", GetLastError(),
            "). Add ", ApiBaseUrl, " to Tools > Options > Expert Advisors > allowed WebRequest URLs.");
      return;
   }
   if(status >= 300)
   {
      Print("MasterCopier: signal POST returned HTTP ", status, ": ", CharArrayToString(result));
   }
}

void OnTradeTransaction(const MqlTradeTransaction &trans, const MqlTradeRequest &request, const MqlTradeResult &result)
{
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      if(!HistoryDealSelect(trans.deal)) return;

      long positionId   = (long)HistoryDealGetInteger(trans.deal, DEAL_POSITION_ID);
      long entry        = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
      long dealType     = HistoryDealGetInteger(trans.deal, DEAL_TYPE);
      string symbol     = HistoryDealGetString(trans.deal, DEAL_SYMBOL);
      double volume     = HistoryDealGetDouble(trans.deal, DEAL_VOLUME);
      double price      = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
      string comment    = HistoryDealGetString(trans.deal, DEAL_COMMENT);

      if(dealType != DEAL_TYPE_BUY && dealType != DEAL_TYPE_SELL) return;
      string side = (dealType == DEAL_TYPE_BUY) ? "buy" : "sell";

      if(entry == DEAL_ENTRY_IN)
      {
         double sl = 0, tp = 0;
         if(PositionSelectByTicket(positionId))
         {
            sl = PositionGetDouble(POSITION_SL);
            tp = PositionGetDouble(POSITION_TP);
         }
         SendSignal("open", positionId, symbol, side, volume, price, sl, tp, comment);
      }
      else if(entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY)
      {
         SendSignal("close", positionId, symbol, side, volume, price, 0, 0, comment);
      }
      // DEAL_ENTRY_INOUT (partial close/reverse) intentionally not handled in v1 -
      // see ea/README.md "Known limitations".
   }
   else if(trans.type == TRADE_TRANSACTION_POSITION)
   {
      if(!PositionSelectByTicket(trans.position)) return;
      string symbol = PositionGetString(POSITION_SYMBOL);
      long posType  = PositionGetInteger(POSITION_TYPE);
      string side   = (posType == POSITION_TYPE_BUY) ? "buy" : "sell";
      double volume = PositionGetDouble(POSITION_VOLUME);
      double sl     = PositionGetDouble(POSITION_SL);
      double tp     = PositionGetDouble(POSITION_TP);
      double openPrice = PositionGetDouble(POSITION_PRICE_OPEN);

      SendSignal("modify", (long)trans.position, symbol, side, volume, openPrice, sl, tp, "");
   }
}
