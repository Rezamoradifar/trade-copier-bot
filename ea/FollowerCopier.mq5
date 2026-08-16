//+------------------------------------------------------------------+
//| FollowerCopier.mq5                                               |
//| Attach to a subscriber's chart. Polls the backend for pending    |
//| signals and replicates them using this account's configured lot  |
//| sizing, symbol filters and daily-loss cutoff. See ea/README.md.  |
//+------------------------------------------------------------------+
#property copyright "trade-copier-bot"
#property strict
#include <Trade\Trade.mqh>
#include "JsonLite.mqh"

input string ApiBaseUrl          = "https://your-api-domain.example.com"; // Backend base URL (no trailing slash)
input string LicenseKey          = "";                                    // From the Telegram bot after purchase
input int    PollIntervalSeconds = 2;                                     // How often to check for new signals
input long   MagicNumber         = 20240001;                              // Identifies this EA's own positions

CTrade trade;

datetime g_currentDay = 0;
double   g_dayStartEquity = 0;
bool     g_dailyLossLimitHit = false;
string   g_lastLoggedLicenseStatus = "";

int OnInit()
{
   trade.SetExpertMagicNumber(MagicNumber);
   EventSetTimer(MathMax(1, PollIntervalSeconds));
   ResetDailyTrackingIfNeeded();
   Print("FollowerCopier: initialized, polling every ", PollIntervalSeconds, "s.");
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

double NormalizeVolume(const string symbol, double volume)
{
   double minVol  = SymbolInfoDouble(symbol, SYMBOL_VOLUME_MIN);
   double maxVol  = SymbolInfoDouble(symbol, SYMBOL_VOLUME_MAX);
   double step    = SymbolInfoDouble(symbol, SYMBOL_VOLUME_STEP);
   if(step <= 0) step = 0.01;
   double normalized = MathRound(volume / step) * step;
   if(normalized < minVol) normalized = minVol;
   if(maxVol > 0 && normalized > maxVol) normalized = maxVol;
   return NormalizeDouble(normalized, 2);
}

// mode: "fixed" | "multiplier" | "riskPercent"
double ComputeLotSize(const string symbol, const string mode, const double value,
                       const double masterVolume, const double price, const double sl)
{
   if(mode == "fixed") return NormalizeVolume(symbol, value);

   if(mode == "riskPercent")
   {
      double tickValue = SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_VALUE);
      double tickSize  = SymbolInfoDouble(symbol, SYMBOL_TRADE_TICK_SIZE);
      double stopDistance = MathAbs(price - sl);
      if(sl > 0 && price > 0 && tickValue > 0 && tickSize > 0 && stopDistance > 0)
      {
         double equity = AccountInfoDouble(ACCOUNT_EQUITY);
         double riskAmount = equity * value / 100.0;
         double valuePerLot = (stopDistance / tickSize) * tickValue;
         if(valuePerLot > 0) return NormalizeVolume(symbol, riskAmount / valuePerLot);
      }
      // No stop-loss to size against - fall back to a 1x multiplier rather than
      // guessing, so a missing SL never silently produces an oversized position.
      return NormalizeVolume(symbol, masterVolume);
   }

   // "multiplier" (default)
   return NormalizeVolume(symbol, masterVolume * value);
}

// allowedSymbolsRaw is the raw JSON array text, e.g. ["EURUSD","GBPUSD"], or "" for null/all-symbols.
bool IsSymbolAllowed(const string symbol, const string allowedSymbolsRaw)
{
   if(StringLen(allowedSymbolsRaw) == 0) return true; // null/absent = all symbols
   return StringFind(allowedSymbolsRaw, "\"" + symbol + "\"") >= 0;
}

ulong FindPositionByMasterTicket(const long masterTicket)
{
   string tag = "MC:" + IntegerToString(masterTicket);
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(!PositionSelectByTicket(ticket)) continue;
      if((long)PositionGetInteger(POSITION_MAGIC) != MagicNumber) continue;
      if(StringFind(PositionGetString(POSITION_COMMENT), tag) >= 0) return ticket;
   }
   return 0;
}

void ResetDailyTrackingIfNeeded()
{
   MqlDateTime now;
   TimeToStruct(TimeCurrent(), now);
   datetime today = StringToTime(StringFormat("%04d.%02d.%02d", now.year, now.mon, now.day));
   if(today != g_currentDay)
   {
      g_currentDay = today;
      g_dayStartEquity = AccountInfoDouble(ACCOUNT_EQUITY);
      g_dailyLossLimitHit = false;
   }
}

// Sums realized P/L (profit + swap + commission) for this EA's deals since day start.
double TodaysRealizedPnl()
{
   if(!HistorySelect(g_currentDay, TimeCurrent())) return 0;
   double total = 0;
   int deals = HistoryDealsTotal();
   for(int i = 0; i < deals; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if((long)HistoryDealGetInteger(ticket, DEAL_MAGIC) != MagicNumber) continue;
      total += HistoryDealGetDouble(ticket, DEAL_PROFIT)
             + HistoryDealGetDouble(ticket, DEAL_SWAP)
             + HistoryDealGetDouble(ticket, DEAL_COMMISSION);
   }
   return total;
}

void AckSignal(const string signalId, const string status, const long resultTicket, const string message)
{
   string url = ApiBaseUrl + "/api/signals/ack";
   string headers = "Content-Type: application/json\r\nx-license-key: " + LicenseKey + "\r\n";
   string ticketField = resultTicket > 0 ? StringFormat(",\"resultTicket\":%I64d", resultTicket) : "";
   string body = StringFormat(
      "{\"signalId\":\"%s\",\"followerAccountNumber\":\"%I64d\",\"status\":\"%s\"%s,\"message\":\"%s\"}",
      signalId, AccountInfoInteger(ACCOUNT_LOGIN), status, ticketField, JsonEscape(message)
   );

   uchar data[]; StringToCharArray(body, data, 0, StringLen(body));
   uchar result[]; string resultHeaders;
   WebRequest("POST", url, headers, 5000, data, result, resultHeaders);
}

void ProcessSignal(const string json, const string lotSizingMode, const double lotSizingValue,
                    const string allowedSymbolsRaw)
{
   string id      = JsonGetString(json, "id");
   string action  = JsonGetString(json, "action");
   string symbol  = JsonGetString(json, "symbol");
   string side    = JsonGetString(json, "side");
   double volume  = JsonGetNumber(json, "volume");
   double price   = JsonGetNumber(json, "price");
   double sl      = JsonGetNumber(json, "sl");
   double tp      = JsonGetNumber(json, "tp");
   long masterTicket = (long)JsonGetNumber(json, "masterTicket");

   if(!IsSymbolAllowed(symbol, allowedSymbolsRaw))
   {
      AckSignal(id, "rejected", 0, "symbol not in allowed list");
      return;
   }

   if(!SymbolSelect(symbol, true))
   {
      AckSignal(id, "error", 0, "symbol not available on this account");
      return;
   }

   if(action == "open")
   {
      if(g_dailyLossLimitHit)
      {
         AckSignal(id, "rejected", 0, "daily loss limit reached");
         return;
      }

      double lots = ComputeLotSize(symbol, lotSizingMode, lotSizingValue, volume, price, sl);
      ENUM_ORDER_TYPE orderType = (side == "buy") ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
      double execPrice = (side == "buy") ? SymbolInfoDouble(symbol, SYMBOL_ASK) : SymbolInfoDouble(symbol, SYMBOL_BID);
      string comment = "MC:" + IntegerToString(masterTicket);

      bool ok = trade.PositionOpen(symbol, orderType, lots, execPrice, sl, tp, comment);
      if(ok) AckSignal(id, "filled", (long)trade.ResultOrder(), "");
      else AckSignal(id, "error", 0, "PositionOpen failed: " + IntegerToString(trade.ResultRetcode()));
   }
   else if(action == "close")
   {
      ulong ticket = FindPositionByMasterTicket(masterTicket);
      if(ticket == 0)
      {
         AckSignal(id, "rejected", 0, "no matching open position");
         return;
      }
      bool ok = trade.PositionClose(ticket);
      if(ok) AckSignal(id, "filled", (long)ticket, "");
      else AckSignal(id, "error", 0, "PositionClose failed: " + IntegerToString(trade.ResultRetcode()));
   }
   else if(action == "modify")
   {
      ulong ticket = FindPositionByMasterTicket(masterTicket);
      if(ticket == 0)
      {
         AckSignal(id, "rejected", 0, "no matching open position");
         return;
      }
      bool ok = trade.PositionModify(ticket, sl, tp);
      if(ok) AckSignal(id, "filled", (long)ticket, "");
      else AckSignal(id, "error", 0, "PositionModify failed: " + IntegerToString(trade.ResultRetcode()));
   }
}

void OnTimer()
{
   ResetDailyTrackingIfNeeded();

   string url = ApiBaseUrl + "/api/signals/pending";
   string headers = "x-license-key: " + LicenseKey + "\r\nx-account-number: " + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "\r\n";

   uchar data[];
   uchar result[];
   string resultHeaders;
   int status = WebRequest("GET", url, headers, 5000, data, result, resultHeaders);
   if(status == -1)
   {
      Print("FollowerCopier: WebRequest failed (", GetLastError(),
            "). Add ", ApiBaseUrl, " to Tools > Options > Expert Advisors > allowed WebRequest URLs.");
      return;
   }
   if(status != 200)
   {
      Print("FollowerCopier: poll returned HTTP ", status);
      return;
   }

   string json = CharArrayToString(result);
   string licenseStatus = JsonGetString(json, "licenseStatus");
   if(licenseStatus != g_lastLoggedLicenseStatus)
   {
      Print("FollowerCopier: license status = ", licenseStatus);
      g_lastLoggedLicenseStatus = licenseStatus;
   }
   if(licenseStatus != "active") return;

   string configJson = JsonGetRaw(json, "config");
   bool enabled = (StringLen(configJson) == 0) || JsonGetBool(configJson, "enabled");
   if(!enabled) return;

   string lotSizingMode = StringLen(configJson) > 0 ? JsonGetString(configJson, "lotSizingMode") : "multiplier";
   if(StringLen(lotSizingMode) == 0) lotSizingMode = "multiplier";
   double lotSizingValue = StringLen(configJson) > 0 ? JsonGetNumber(configJson, "lotSizingValue") : 1.0;
   if(lotSizingValue <= 0) lotSizingValue = 1.0;
   double maxDailyLossPercent = StringLen(configJson) > 0 ? JsonGetNumber(configJson, "maxDailyLossPercent") : 5.0;
   string allowedSymbolsRaw = StringLen(configJson) > 0 ? JsonGetRaw(configJson, "allowedSymbols") : "";

   if(g_dayStartEquity > 0 && !g_dailyLossLimitHit)
   {
      double pnl = TodaysRealizedPnl();
      if(pnl < 0 && (-pnl / g_dayStartEquity * 100.0) >= maxDailyLossPercent)
      {
         g_dailyLossLimitHit = true;
         Print("FollowerCopier: daily loss limit (", maxDailyLossPercent, "%) reached - pausing new opens until tomorrow.");
      }
   }

   string signalsJson = JsonGetRaw(json, "signals");
   if(StringLen(signalsJson) == 0) return;

   string objects[];
   int count = JsonSplitObjects(signalsJson, objects);
   for(int i = 0; i < count; i++)
   {
      ProcessSignal(objects[i], lotSizingMode, lotSizingValue, allowedSymbolsCsv);
   }
}
