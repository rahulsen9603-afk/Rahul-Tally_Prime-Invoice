import React from 'react';
import { InvoiceBill, InvoiceSettings } from '../utils/tallyData';
import { buildInvoicePages, getPaperTransform } from '../utils/tallyInvoice';

interface InvoiceSvgRendererProps {
  bill: InvoiceBill;
  settings: InvoiceSettings;
  zoom: string;
}

export const InvoiceSvgRenderer: React.FC<InvoiceSvgRendererProps> = ({
  bill,
  settings,
  zoom,
}) => {
  const { pw, ph, scale, dx, dy } = getPaperTransform(settings.paper);
  const pages = buildInvoicePages(bill, settings);

  const svgStyle: React.CSSProperties =
    zoom === 'fit'
      ? { width: '100%', maxWidth: `${Math.round(pw * 1.1)}px`, height: 'auto' }
      : { width: `${Math.round(pw * Number(zoom))}px`, height: 'auto' };

  return (
    <>
      {pages.map((cmds, pageIdx) => (
        <svg
          key={`${bill.billNo}-page-${pageIdx}`}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${pw} ${ph}`}
          style={svgStyle}
          className="bg-white shadow-[0_14px_36px_rgba(0,0,0,0.42)] rounded-[2px] block"
        >
          <rect x={0} y={0} width={pw} height={ph} fill="#ffffff" />
          <g transform={`translate(${dx.toFixed(2)},${dy.toFixed(2)}) scale(${scale.toFixed(5)})`}>
            {cmds.map((c, idx) => {
              if (c.type === 'fillRect') {
                return (
                  <rect
                    key={idx}
                    x={c.x}
                    y={c.y}
                    width={c.w}
                    height={c.h}
                    fill={c.color}
                    stroke="none"
                  />
                );
              }
              if (c.type === 'rect') {
                return (
                  <rect
                    key={idx}
                    x={c.x}
                    y={c.y}
                    width={c.w}
                    height={c.h}
                    fill="none"
                    stroke="#000"
                    strokeWidth={c.lw}
                  />
                );
              }
              if (c.type === 'line') {
                return (
                  <line
                    key={idx}
                    x1={c.x1}
                    y1={c.y1}
                    x2={c.x2}
                    y2={c.y2}
                    stroke="#000"
                    strokeWidth={c.lw}
                  />
                );
              }
              if (c.type === 'rupee') {
                return (
                  <text
                    key={idx}
                    x={c.x}
                    y={c.y}
                    fontFamily="Arial,Helvetica,sans-serif"
                    fontSize={c.size}
                    fontWeight="bold"
                    fill="#000"
                  >
                    &#8377;
                  </text>
                );
              }
              const anchor =
                c.align === 'right' ? 'end' : c.align === 'center' ? 'middle' : 'start';
              return (
                <text
                  key={idx}
                  x={c.x}
                  y={c.y}
                  fontFamily="Arial,Helvetica,sans-serif"
                  fontSize={c.size}
                  fontWeight={c.bold ? 'bold' : 'normal'}
                  fontStyle={c.italic ? 'italic' : 'normal'}
                  textAnchor={anchor}
                  textDecoration={c.underline ? 'underline' : undefined}
                  fill="#000"
                >
                  {c.str}
                </text>
              );
            })}
          </g>
        </svg>
      ))}
    </>
  );
};
