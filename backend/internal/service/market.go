package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"
)

var marketClient = &http.Client{Timeout: 8 * time.Second}

// marketPrice reads the newest daily row of tgju.org for 18-karat gold (rials per gram):
// [open, low, high, close, change, change %, date, Jalali date]. The close moves during
// the day. A row that does not look like that is refused, never guessed.
func marketPrice(ctx context.Context, url string) (price18 int64, day string, err error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return 0, "", err
	}
	// Some cache servers of the site are a day behind; a unique query skips them.
	q := req.URL.Query()
	q.Set("_", strconv.FormatInt(time.Now().UnixNano(), 10))
	req.URL.RawQuery = q.Encode()
	res, err := marketClient.Do(req)
	if err != nil {
		return 0, "", err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return 0, "", fmt.Errorf("status %d", res.StatusCode)
	}
	var body struct {
		Data [][]string `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&body); err != nil {
		return 0, "", err
	}
	if len(body.Data) == 0 || len(body.Data[0]) < 7 {
		return 0, "", errors.New("no price row")
	}
	row := body.Data[0]
	var n [4]int64
	for i := range n {
		if n[i], err = strconv.ParseInt(strings.ReplaceAll(row[i], ",", ""), 10, 64); err != nil {
			return 0, "", err
		}
	}
	low, high, last := n[1], n[2], n[3]
	if low <= 0 || last < low || last > high || high > maxAmount {
		return 0, "", fmt.Errorf("unexpected price row %q", row[:4])
	}
	d, err := time.Parse("2006/01/02", row[6])
	if err != nil {
		return 0, "", err
	}
	return last, d.Format(time.DateOnly), nil
}
