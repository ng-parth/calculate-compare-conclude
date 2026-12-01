import React, {useEffect, useRef, useState} from 'react';
import {Card, Dropdown, Form, Input, Menu, Modal, notification, Typography} from "antd";
import {EditOutlined, EyeInvisibleOutlined, ExclamationCircleOutlined, LinkOutlined, MoreOutlined, SyncOutlined} from "@ant-design/icons";
import {getCurrentTime, getRouteStatusApi, putRouteApi, validateAndSortBuses} from "../redux/services/LetsGoService";
import ErrorReportingService from "../redux/services/ErrorReportingService";
import moment from "moment/moment";
import {Link} from "react-router-dom";

const {Meta} = Card;

const RouteWidget = props => {
    const { route, lastUpdateTs = null, onHide } = props;
    const [loading, setLoading] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [buses, setBuses] = useState([]);
    const [isErrorReported, setIsErrorReported] = useState(false);
    const busRespRef = useRef(null);
    const enableReportError = lastUpdated && busRespRef.current && !isErrorReported;
    const [showReportErrorModal, setReportErrorModal] = useState(false);
    const [discrepancyForm] = Form.useForm();

    useEffect(() => {
        if (!lastUpdated) return
        setLoading(true)
        getRouteStatusApi(route.id).then(({data}) => {
            // console.log(data.data);
            const respData = data.data;
            let buses = [];
            const keys = Object.keys(respData.stopsEta[route.defaultStopId]);
            const newStopsEta = {};
            newStopsEta[route.defaultStopId] = {};
            for(let key of keys) {
                const busData = JSON.parse(respData.stopsEta[route.defaultStopId][key]);
                busData.dts = moment(busData.tS).format();
                busData.timeDiff = moment(busData.tS).fromNow();
                if (busData.eta > 0) {
                    busData.etaMsg = `In ${Math.floor(busData.eta / 60)} mins`;
                    buses.push(busData);
                }
                newStopsEta[route.defaultStopId][key] = busData;
            }
            buses = validateAndSortBuses(buses);
            busRespRef.current = {...respData, stopsEta: newStopsEta};
            setBuses(buses);
            setLoading(false);
        }).catch(err => {
            console.log('Err @getRouteStatusApi: ', err)
            notification.error({ message: 'Fail to load route status :\'('});
            setLoading(false);
        })
    }, [lastUpdated]);

    useEffect(() => {
        if (lastUpdateTs) setLastUpdated(lastUpdateTs);
    }, [lastUpdateTs])

    const reportDiscrepancy = () => {
        if (!enableReportError) return;
        discrepancyForm.setFieldsValue({...route, comment: ''})
        setReportErrorModal(true);
    }
    const reportBusDiscrepancy = ({comment}) => {
        setLoading(true);
        const err = ErrorReportingService.getErrorObj({
            name: 'BUS_STATUS_DISCREPANCY',
            reportData: {
                route, routeResp: busRespRef.current, comment
            }
        })
        ErrorReportingService.reportError(err).then(() => {
            setLoading(false);
            notification.success({ message: 'Discrepancy Reported!'});
            setReportErrorModal(false);
            setIsErrorReported(true)
        }).catch(err => {
            setLoading(false);
            notification.error({ message: 'Fail to report discrepancy'});
        })
    }
    const handleHide = () => {
        Modal.confirm({
            title: 'Hide Route',
            content: `Hide "${route.title}" from the list?`,
            okText: 'Hide',
            okType: 'danger',
            cancelText: 'Cancel',
            onOk: () => putRouteApi({...route, status: false}).then(() => onHide?.(route.id)).catch(() => notification.error({message: 'Failed to hide route'})),
        });
    };

    const overflowMenu = (
        <Menu>
            {(!route.defaultStopId || !route.webUrl) && <Menu.Item key="edit"><Link to={`/lets-go/rinfo/${route.id}`}><EditOutlined /> Edit</Link></Menu.Item>}
            {route.defaultStopId && <Menu.Item key="report"><span style={{color: enableReportError ? '#f50' : '#aaa'}} onClick={reportDiscrepancy}><ExclamationCircleOutlined /> Report</span></Menu.Item>}
            <Menu.Item key="hide"><span style={{color: '#f50'}} onClick={handleHide}><EyeInvisibleOutlined /> Hide</span></Menu.Item>
        </Menu>
    );

    const actions = [];
    if (route.defaultStopId) actions.push(<SyncOutlined spin={loading} onClick={() => setLastUpdated(getCurrentTime())} style={{color: '#1677ff'}}/>);
    if (route.webUrl) actions.push(<a href={route.webUrl} rel="noopener noreferrer" target={"_blank"}><LinkOutlined style={{color: '#1677ff'}}/></a>);
    actions.push(<Dropdown overlay={overflowMenu} trigger={['click']}><MoreOutlined /></Dropdown>);

    return <>
        <Card
        actions={actions}
        className="bus-route-widget"
        style={{width: '100%'}}
    >
        <Meta
            title={route.title}
            description={route.routeName}
        />
        {buses?.map((bus, index) =>  <div key={bus.vNo + '-' + index} className={`bus-route-widget--bus ${!bus.isValidEta ? 'outdated' : ''}`}>
            <div className="bus-route-widget--bus-title">{bus.vNo} : {bus.etaMsg}</div>
            <Typography.Text disabled>{bus?.timeDiff} {bus.isHalted ? ': Halted' : '' }</Typography.Text>
        </div>)}
        {lastUpdated && !loading && !buses.length && <div><Typography.Text type="warning">No running bus found</Typography.Text></div>}
        {lastUpdated && (<Typography.Text type="secondary">@{lastUpdated}</Typography.Text>)}
    </Card>
        <Modal
            title="Route Discrepancy"
            open={showReportErrorModal}
            onOk={discrepancyForm.submit}
            onCancel={() => setReportErrorModal(false)}
            okText="Report Discrepancy"
            confirmLoading={loading}
            destroyOnClose
        >
            <Form onFinish={reportBusDiscrepancy} layout="vertical" form={discrepancyForm}>
                <Form.Item name="busNo" label="Bus No" rules={[{required: true}]}>
                    <Input disabled/>
                </Form.Item>
                <Form.Item name="routeName" label="Route Name" rules={[{required: true}]}>
                    <Input placeholder="eg: Worli to Airoli" disabled/>
                </Form.Item>
                <Form.Item name="stopName" label="Stop Name" rules={[{required: true}]}>
                    <Input placeholder="eg: Century Bazaar" disabled/>
                </Form.Item>
                <Form.Item name="comment" label="Comment">
                    <Input />
                </Form.Item>
            </Form>
        </Modal>
        </>
}

export default RouteWidget;
